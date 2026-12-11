using Pharmaverzum.Api.Infrastructure;

namespace Pharmaverzum.Api.Features.Substitution;

/// <summary>Idősáv típusai és alapértelmezett óráik (DE 8–13, DU 13–20, EN 8–20, UG 20–8).</summary>
public static class Slots
{
    public static readonly IReadOnlyDictionary<string, (TimeOnly Start, TimeOnly End, string Label)> Defaults =
        new Dictionary<string, (TimeOnly, TimeOnly, string)>
        {
            ["morning"] = (new(8, 0), new(13, 0), "délelőtt"),
            ["afternoon"] = (new(13, 0), new(20, 0), "délután"),
            ["full_day"] = (new(8, 0), new(20, 0), "egész nap"),
            ["night_duty"] = (new(20, 0), new(8, 0), "ügyelet"),
        };

    public static string Label(string slotType) => Defaults.TryGetValue(slotType, out var d) ? d.Label : slotType;

    /// <summary>Kitölti az órákat a típus alapértelmezésével; csak együtt adhatók meg, és nem lehetnek egyenlők.</summary>
    public static (TimeOnly Start, TimeOnly End) Resolve(string slotType, TimeOnly? start, TimeOnly? end)
    {
        if (!Defaults.TryGetValue(slotType, out var d))
            throw new DomainException("Ismeretlen idősáv.");
        if (start is null != end is null)
            throw new DomainException("A kezdést és a befejezést együtt kell megadni, vagy egyiket sem.");
        var s = start ?? d.Start;
        var e = end ?? d.End;
        if (s == e) throw new DomainException("A kezdés és a befejezés nem lehet azonos.");
        if (e < s && slotType != "night_duty")
            throw new DomainException("A befejezés legyen a kezdés után (éjfélen átnyúló sáv csak ügyeletnél lehet).");
        return (s, e);
    }

    public static void RequirePlanningDay(DateOnly day)
    {
        if (day < Clock.Today) throw new DomainException("Múltbeli napra nem rögzíthető.");
        if (day > Clock.PlanningHorizonEnd)
            throw new DomainException($"Legfeljebb {Clock.PlanningHorizonMonths} hónapra előre rögzíthető.");
    }

    public static string Describe(DateOnly day, string slotType) =>
        $"{day:yyyy. MM. dd.}, {Label(slotType)}";
}
