using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Tests;

[Collection("app")]
public class AuthTests(TestApp app)
{
    [Fact]
    public async Task Login_is_case_insensitive_and_mode_must_match()
    {
        var c = app.Client();
        var ok = await c.PostAsJsonAsync("/api/auth/login", new { username = "SzentAnna", mode = "pharmacy" });
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var me = await c.GetFromJsonAsync<JsonElement>("/api/auth/me");
        Assert.Equal("pharmacy", me.GetProperty("session").GetProperty("mode").GetString());

        var wrongMode = await app.Client().PostAsJsonAsync("/api/auth/login", new { username = "szentanna", mode = "pharmacist" });
        Assert.Equal(HttpStatusCode.Unauthorized, wrongMode.StatusCode);
    }

    [Fact]
    public async Task Protected_endpoints_require_the_right_mode()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.Client().GetAsync("/api/pharmacy/profile")).StatusCode);
        var pm = await app.LoginAsync("kovacs.eszter", "pharmacist");
        Assert.Equal(HttpStatusCode.Forbidden, (await pm.GetAsync("/api/pharmacy/profile")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await pm.GetAsync("/api/pharmacist/profile")).StatusCode);
    }
}

[Collection("app")]
public class AvailabilityTests(TestApp app)
{
    private static readonly DateOnly D = Clock.Today.AddDays(20);

    [Fact]
    public async Task Overlapping_availability_is_rejected_but_morning_plus_night_duty_is_fine()
    {
        var (_, u) = await app.NewLocumAsync();
        var c = await app.LoginAsync(u, "pharmacist");
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = D, slotType = "morning" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = D, slotType = "night_duty" })).StatusCode);
        var overlap = await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = D, slotType = "afternoon", startTime = "12:00", endTime = "18:00" });
        Assert.Equal(HttpStatusCode.Conflict, overlap.StatusCode);
        // a másnap reggel 7-es kezdés ütközik az előző esti ügyelettel (20–08)
        var nextMorning = await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = D.AddDays(1), slotType = "morning", startTime = "07:00", endTime = "13:00" });
        Assert.Equal(HttpStatusCode.Conflict, nextMorning.StatusCode);
    }

    [Fact]
    public async Task Planning_horizon_and_past_days_are_enforced()
    {
        var (_, u) = await app.NewLocumAsync();
        var c = await app.LoginAsync(u, "pharmacist");
        var tooFar = await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = Clock.Today.AddMonths(3).AddDays(1), slotType = "morning" });
        Assert.Equal(HttpStatusCode.BadRequest, tooFar.StatusCode);
        var past = await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = Clock.Today.AddDays(-1), slotType = "morning" });
        Assert.Equal(HttpStatusCode.BadRequest, past.StatusCode);
    }

    [Fact]
    public async Task Bulk_fill_skips_conflicting_days()
    {
        var (_, u) = await app.NewLocumAsync();
        var c = await app.LoginAsync(u, "pharmacist");
        var from = Clock.Today.AddDays(30);
        await c.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day = from, slotType = "full_day" });
        var res = await c.PostAsJsonAsync("/api/pharmacist/calendar/availability/bulk",
            new { from, to = from.AddDays(6), weekdays = new[] { 1, 2, 3, 4, 5, 6, 7 }, slotType = "afternoon" });
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(6, body.GetProperty("created").GetInt32());
        Assert.Equal(1, body.GetProperty("skipped").GetInt32());
    }
}

[Collection("app")]
public class BookingFlowTests(TestApp app)
{
    private static async Task<long> CreateNeedAsync(HttpClient ph, DateOnly day, string slot, string? start = null, string? end = null)
    {
        var res = await ph.PostAsJsonAsync("/api/pharmacy/needs", new { day, slotType = slot, startTime = start, endTime = end });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt64();
    }

    private static async Task AddAvailabilityAsync(HttpClient pm, DateOnly day, string slot, string? start = null, string? end = null)
    {
        var res = await pm.PostAsJsonAsync("/api/pharmacist/calendar/availability", new { day, slotType = slot, startTime = start, endTime = end });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    private static async Task<Dictionary<long, string>> CandidatesAsync(HttpClient ph, long needId) =>
        (await ph.GetFromJsonAsync<JsonElement[]>($"/api/pharmacy/needs/{needId}/candidates"))!
            .ToDictionary(x => x.GetProperty("pharmacistId").GetInt64(), x => x.GetProperty("match").GetString()!);

    [Fact]
    public async Task Candidates_respect_area_match_and_privacy()
    {
        var day = Clock.Today.AddDays(40);
        var (_, phU) = await app.NewPharmacyAsync(district: 11);
        var ph = await app.LoginAsync(phU, "pharmacy");

        var (full, fullU) = await app.NewLocumAsync(11);
        var (partial, partialU) = await app.NewLocumAsync(11);
        var (split, splitU) = await app.NewLocumAsync(11);
        var (elsewhere, elsewhereU) = await app.NewLocumAsync(5);
        var (priv, privU) = await app.NewLocumAsync(11, isPrivate: true);

        await AddAvailabilityAsync(await app.LoginAsync(fullU, "pharmacist"), day, "full_day");
        await AddAvailabilityAsync(await app.LoginAsync(partialU, "pharmacist"), day, "afternoon", "14:00", "18:00");
        var s = await app.LoginAsync(splitU, "pharmacist");
        await AddAvailabilityAsync(s, day, "morning");       // 8–13 + 13–20 együtt lefedi az egész napot
        await AddAvailabilityAsync(s, day, "afternoon");
        await AddAvailabilityAsync(await app.LoginAsync(elsewhereU, "pharmacist"), day, "full_day");
        await AddAvailabilityAsync(await app.LoginAsync(privU, "pharmacist"), day, "full_day");

        var needId = await CreateNeedAsync(ph, day, "full_day");
        var c = await CandidatesAsync(ph, needId);
        Assert.Equal("full", c[full]);
        Assert.Equal("partial", c[partial]);
        Assert.Equal("full", c[split]);
        Assert.False(c.ContainsKey(elsewhere));   // nem fedi le a Területe
        Assert.False(c.ContainsKey(priv));        // privát, nincs Kapcsolat

        // nem jelöltnek nem küldhető kérés
        var res = await ph.PostAsJsonAsync($"/api/pharmacy/needs/{needId}/requests", new { pharmacistId = elsewhere });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
    }

    [Fact]
    public async Task Full_flow_request_accept_supersede_cancel_and_connection()
    {
        var day = Clock.Today.AddDays(45);
        var (ph1Id, ph1U) = await app.NewPharmacyAsync();
        var (ph2Id, ph2U) = await app.NewPharmacyAsync();
        var (locum, locumU) = await app.NewLocumAsync(11, isPrivate: true);
        var pm = await app.LoginAsync(locumU, "pharmacist");
        await AddAvailabilityAsync(pm, day, "full_day");

        // privát helyettes Kapcsolat nélkül nem jelölt → előbb legyen Kapcsolat: kézzel nyilvánossá tesszük az első foglaláshoz
        await app.ExecAsync("UPDATE pharmacist SET is_private = false WHERE id = @locum", new { locum });

        var ph1 = await app.LoginAsync(ph1U, "pharmacy");
        var ph2 = await app.LoginAsync(ph2U, "pharmacy");
        var need1 = await CreateNeedAsync(ph1, day, "afternoon");
        var need2 = await CreateNeedAsync(ph2, day, "full_day");

        var r1 = await ph1.PostAsJsonAsync($"/api/pharmacy/needs/{need1}/requests", new { pharmacistId = locum, note = "Pénztár is" });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        var req1 = (await r1.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt64();
        // egy igényhez egyszerre csak egy függő kérés
        Assert.Equal(HttpStatusCode.Conflict, (await ph1.PostAsJsonAsync($"/api/pharmacy/needs/{need1}/requests", new { pharmacistId = locum })).StatusCode);

        var r2 = await ph2.PostAsJsonAsync($"/api/pharmacy/needs/{need2}/requests", new { pharmacistId = locum });
        var req2 = (await r2.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt64();

        // e-mail az outboxba a kérésről
        Assert.True(await app.ScalarAsync<long>("SELECT count(*) FROM email_outbox WHERE recipient_party_id = @locum", new { locum }) >= 2);

        // elfogadás → foglalás, Kapcsolat; a másik, ütköző kérés automatikusan elutasítva
        var acc = await pm.PostAsync($"/api/bookings/requests/{req1}/accept", null);
        Assert.Equal(HttpStatusCode.OK, acc.StatusCode);
        var bookingId = (await acc.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("bookingId").GetInt64();
        Assert.Equal("superseded", await app.ScalarAsync<string>("SELECT status FROM booking_request WHERE id = @req2", new { req2 }));
        Assert.Equal(1, await app.ScalarAsync<long>("SELECT count(*) FROM connection WHERE pharmacy_id = @ph1Id AND pharmacist_id = @locum", new { ph1Id, locum }));
        Assert.Equal(1, await app.ScalarAsync<long>(
            "SELECT count(*) FROM notification WHERE recipient_party_id = @ph2Id AND kind = 'booking_request_superseded'", new { ph2Id }));

        // most már privát: ph1 (Kapcsolat) látja, ph2 nem
        await app.ExecAsync("UPDATE pharmacist SET is_private = true WHERE id = @locum", new { locum });
        Assert.Equal(HttpStatusCode.OK, (await ph1.GetAsync($"/api/pharmacy/locums/{locum}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ph2.GetAsync($"/api/pharmacy/locums/{locum}")).StatusCode);

        // nyitott igény nem törölhető, ha foglalt
        Assert.Equal(HttpStatusCode.Conflict, (await ph1.DeleteAsync($"/api/pharmacy/needs/{need1}")).StatusCode);

        // lemondás → az igény újra nyitott, a Kapcsolat megmarad
        Assert.Equal(HttpStatusCode.NoContent, (await pm.PostAsync($"/api/bookings/{bookingId}/cancel", null)).StatusCode);
        var need = await ph1.GetFromJsonAsync<JsonElement>($"/api/pharmacy/needs/{need1}");
        Assert.Equal("open", need.GetProperty("status").GetString());
        Assert.Equal(1, await app.ScalarAsync<long>("SELECT count(*) FROM connection WHERE pharmacy_id = @ph1Id AND pharmacist_id = @locum", new { ph1Id, locum }));

        // privát, de Kapcsolat: elérhetőség nélkül is kérhető (Q33)
        var otherDay = Clock.Today.AddDays(50);
        var need3 = await CreateNeedAsync(ph1, otherDay, "morning");
        var c = await CandidatesAsync(ph1, need3);
        Assert.Equal("none", c[locum]);
        Assert.Equal(HttpStatusCode.OK, (await ph1.PostAsJsonAsync($"/api/pharmacy/needs/{need3}/requests", new { pharmacistId = locum })).StatusCode);

        // nyitott igény törölhető
        var need4 = await CreateNeedAsync(ph1, otherDay, "afternoon");
        Assert.Equal(HttpStatusCode.NoContent, (await ph1.DeleteAsync($"/api/pharmacy/needs/{need4}")).StatusCode);
    }

    [Fact]
    public async Task Decline_and_withdraw()
    {
        var day = Clock.Today.AddDays(55);
        var (_, phU) = await app.NewPharmacyAsync();
        var (locum, locumU) = await app.NewLocumAsync();
        var pm = await app.LoginAsync(locumU, "pharmacist");
        await AddAvailabilityAsync(pm, day, "full_day");
        var ph = await app.LoginAsync(phU, "pharmacy");
        var needId = await CreateNeedAsync(ph, day, "morning");

        var r = await ph.PostAsJsonAsync($"/api/pharmacy/needs/{needId}/requests", new { pharmacistId = locum });
        var reqId = (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt64();
        Assert.Equal(HttpStatusCode.NoContent, (await pm.PostAsync($"/api/bookings/requests/{reqId}/decline", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await pm.PostAsync($"/api/bookings/requests/{reqId}/accept", null)).StatusCode);

        var r2 = await ph.PostAsJsonAsync($"/api/pharmacy/needs/{needId}/requests", new { pharmacistId = locum });
        var req2 = (await r2.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt64();
        Assert.Equal(HttpStatusCode.NoContent, (await ph.PostAsync($"/api/pharmacy/requests/{req2}/withdraw", null)).StatusCode);
        Assert.Equal("withdrawn", await app.ScalarAsync<string>("SELECT status FROM booking_request WHERE id = @req2", new { req2 }));
    }

    [Fact]
    public async Task Review_only_for_completed_booking_within_14_days_once()
    {
        var (phId, phU) = await app.NewPharmacyAsync();
        var (locum, locumU) = await app.NewLocumAsync();
        // múltbeli foglalások közvetlenül SQL-lel (a felület nem enged múltba foglalni)
        async Task<long> PastBookingAsync(int daysAgo) => await app.ScalarAsync<long>(
            """
            WITH n AS (INSERT INTO need (pharmacy_id, day, slot_type, start_time, end_time)
                       VALUES (@phId, current_date - @daysAgo, 'morning', '08:00', '13:00') RETURNING id, period),
                 q AS (INSERT INTO booking_request (need_id, pharmacist_id, status, resolved_at)
                       SELECT id, @locum, 'accepted', now() FROM n RETURNING id, need_id)
            INSERT INTO booking (request_id, need_id, pharmacist_id, period)
            SELECT q.id, q.need_id, @locum, n.period FROM q JOIN n ON n.id = q.need_id RETURNING id
            """, new { phId, locum, daysAgo });

        var recent = await PastBookingAsync(3);
        var old = await PastBookingAsync(20);
        var ph = await app.LoginAsync(phU, "pharmacy");

        Assert.Equal(HttpStatusCode.NoContent, (await ph.PostAsJsonAsync($"/api/bookings/{recent}/review", new { stars = 5, text = "Kiváló" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await ph.PostAsJsonAsync($"/api/bookings/{recent}/review", new { stars = 4 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ph.PostAsJsonAsync($"/api/bookings/{old}/review", new { stars = 4 })).StatusCode);

        // a helyettes is értékelheti a patikát
        var pm = await app.LoginAsync(locumU, "pharmacist");
        Assert.Equal(HttpStatusCode.NoContent, (await pm.PostAsJsonAsync($"/api/bookings/{recent}/review", new { stars = 4 })).StatusCode);

        // a lista jelzi, hogy már értékelte
        var items = await ph.GetFromJsonAsync<JsonElement[]>("/api/bookings");
        var item = items!.Single(i => i.GetProperty("bookingId").ValueKind == JsonValueKind.Number && i.GetProperty("bookingId").GetInt64() == recent);
        Assert.Equal("booking_completed", item.GetProperty("state").GetString());
        Assert.False(item.GetProperty("canReview").GetBoolean());
        Assert.Equal(5, item.GetProperty("myReviewStars").GetInt32());
    }
}

[Collection("app")]
public class PublicTests(TestApp app)
{
    [Fact]
    public async Task Toplist_masks_names_for_guests_only()
    {
        var (privId, _) = await app.NewLocumAsync(isPrivate: true);
        var guest = await app.Client().GetFromJsonAsync<JsonElement[]>("/api/toplist");
        Assert.Contains(guest!, r => r.GetProperty("name").GetString() == "Dr. Szabó P.");
        var ph = await app.LoginAsync("szentanna", "pharmacy");
        var logged = await ph.GetFromJsonAsync<JsonElement[]>("/api/toplist");
        Assert.Contains(logged!, r => r.GetProperty("name").GetString() == "Dr. Szabó Péter");
        // privát profil nincs a toplistán
        Assert.DoesNotContain(logged!, r => r.GetProperty("pharmacistId").GetInt64() == privId);
    }

    [Fact]
    public async Task Locum_map_counts_public_locums_per_county()
    {
        var map = await app.Client().GetFromJsonAsync<JsonElement[]>("/api/public/locum-map");
        var budapest = map!.Single(c => c.GetProperty("countyName").GetString() == "Budapest");
        Assert.True(budapest.GetProperty("locums").GetInt32() >= 5);
    }

    [Fact]
    public async Task Reference_lists_ksh_localities()
    {
        var pest = await app.Client().GetFromJsonAsync<JsonElement[]>("/api/ref/counties/14/localities");
        Assert.Contains(pest!, l => l.GetProperty("name").GetString() == "Budaörs");
        Assert.True(pest!.Length > 150);
    }
}
