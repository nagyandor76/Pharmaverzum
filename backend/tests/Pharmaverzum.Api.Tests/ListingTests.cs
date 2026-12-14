using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Pharmaverzum.Api.Tests;

/// <summary>Hirdetések és álláskeresők nyilvános nézete: mit lát a vendég és mit a belépett felhasználó.</summary>
[Collection("app")]
public class ListingTests(TestApp app)
{
    private static JsonElement[] Arr(JsonElement e) => e.EnumerateArray().ToArray();
    private static bool IsNull(JsonElement e, string prop) => e.GetProperty(prop).ValueKind == JsonValueKind.Null;

    [Fact]
    public async Task Guest_sees_contact_names_but_never_phone_or_email()
    {
        var guest = app.Client();
        foreach (var path in new[] { "/api/public/jobs", "/api/public/ads" })
        {
            var rows = Arr(await guest.GetFromJsonAsync<JsonElement>(path));
            Assert.NotEmpty(rows);
            Assert.All(rows, r => { Assert.True(IsNull(r, "phone")); Assert.True(IsNull(r, "email")); });
        }
        var sale = await guest.GetFromJsonAsync<JsonElement>("/api/public/sales/1");
        Assert.Equal("Dr. Gulyás Márta", sale.GetProperty("contactName").GetString());
        Assert.True(IsNull(sale, "phone"));
        Assert.True(IsNull(sale, "email"));

        var member = await app.LoginAsync("kovacs.eszter", "pharmacist");
        var jobs = Arr(await member.GetFromJsonAsync<JsonElement>("/api/public/jobs"));
        Assert.All(jobs, r => Assert.False(IsNull(r, "phone")));
        var sale1 = await member.GetFromJsonAsync<JsonElement>("/api/public/sales/1");
        Assert.Equal("+36 22 555 0108", sale1.GetProperty("phone").GetString());
    }

    [Fact]
    public async Task Anonymous_sale_hides_name_and_contact_even_when_logged_in()
    {
        var member = await app.LoginAsync("szentanna", "pharmacy");
        var s = await member.GetFromJsonAsync<JsonElement>("/api/public/sales/2");
        Assert.True(s.GetProperty("card").GetProperty("isAnonymous").GetBoolean());
        Assert.True(IsNull(s, "contactName"));
        Assert.True(IsNull(s, "phone"));
        Assert.True(IsNull(s, "address"));
    }

    [Fact]
    public async Task Lease_listings_are_not_public_yet()
    {
        var guest = app.Client();
        var ids = Arr(await guest.GetFromJsonAsync<JsonElement>("/api/public/sales")).Select(r => r.GetProperty("id").GetInt64()).ToList();
        Assert.DoesNotContain(5L, ids); // a demóadat kiadó patikája
        Assert.Equal(HttpStatusCode.NotFound, (await guest.GetAsync("/api/public/sales/5")).StatusCode);
    }

    [Fact]
    public async Task Expired_listing_is_neither_listed_nor_reachable()
    {
        var id = await app.ScalarAsync<long>(
            """
            INSERT INTO classified_ad (owner_party_id, category, offer_kind, title, description, county_id, contact_phone,
                                       status, published_at, expires_at)
            VALUES (1, 'other', 'offer', 'Lejárt hirdetés', 'x', 1, '+36 1 000', 'active', now() - interval '70 days', now() - interval '1 day')
            RETURNING id
            """);
        var guest = app.Client();
        var ids = Arr(await guest.GetFromJsonAsync<JsonElement>("/api/public/ads")).Select(r => r.GetProperty("id").GetInt64());
        Assert.DoesNotContain(id, ids);
        Assert.Equal(HttpStatusCode.NotFound, (await guest.GetAsync($"/api/public/ads/{id}")).StatusCode);
    }

    [Fact]
    public async Task Job_seekers_respect_privacy_and_field_visibility()
    {
        var (_, privateUser) = await app.NewLocumAsync(isPrivate: true);
        await app.ExecAsync("UPDATE pharmacist SET is_open_to_job = true WHERE id = (SELECT id FROM party WHERE username = @u)", new { u = privateUser });

        var guestRows = Arr(await app.Client().GetFromJsonAsync<JsonElement>("/api/public/job-seekers"));
        Assert.DoesNotContain(guestRows, r => r.GetProperty("name").GetString()!.Contains(privateUser));
        var eszterGuest = guestRows.Single(r => r.GetProperty("id").GetInt64() == 101);
        Assert.Equal("Dr. Kovács E.", eszterGuest.GetProperty("name").GetString());
        Assert.Equal(12, eszterGuest.GetProperty("yearsOfExperience").GetInt32()); // 'public'
        Assert.True(IsNull(eszterGuest, "phone"));                                  // 'members'

        var member = await app.LoginAsync("szentanna", "pharmacy");
        var rows = Arr(await member.GetFromJsonAsync<JsonElement>("/api/public/job-seekers"));
        var eszter = rows.Single(r => r.GetProperty("id").GetInt64() == 101);
        Assert.Equal("Dr. Kovács Eszter", eszter.GetProperty("name").GetString());
        Assert.Equal("+36 30 555 2001", eszter.GetProperty("phone").GetString());
        var bence = rows.Single(r => r.GetProperty("id").GetInt64() == 104);
        Assert.True(IsNull(bence, "phone"));                                        // 'hidden'
        Assert.False(IsNull(bence, "email"));
    }

    [Fact]
    public async Task Phone_and_email_can_not_be_made_public()
    {
        var (_, u) = await app.NewLocumAsync();
        var c = await app.LoginAsync(u, "pharmacist");
        var p = await c.GetFromJsonAsync<JsonElement>("/api/pharmacist/profile");
        Assert.Equal("pharmacist", p.GetProperty("qualification").GetString());
        Assert.Equal("members", p.GetProperty("jobShowPhone").GetString());

        object Body(string phone) => new
        {
            displayName = "Teszt", phone = "+36 1 000", email = u + "@t.hu", isLocum = true, isOpenToJob = true, isPrivate = false,
            qualification = "assistant", jobShowPhone = phone,
        };
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/pharmacist/profile", Body("public"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.PutAsJsonAsync("/api/pharmacist/profile", Body("hidden"))).StatusCode);
        var after = await c.GetFromJsonAsync<JsonElement>("/api/pharmacist/profile");
        Assert.Equal("assistant", after.GetProperty("qualification").GetString());
        Assert.Equal("hidden", after.GetProperty("jobShowPhone").GetString());
    }
}
