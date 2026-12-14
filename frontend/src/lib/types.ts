// Az API (C#) válaszainak típusai. Később az /api/openapi.json-ból generálhatók.

export type Mode = "pharmacy" | "pharmacist";
export type Session = { partyId: number; mode: Mode; displayName: string };
export type SlotType = "morning" | "afternoon" | "full_day" | "night_duty";

export type County = { id: number; name: string; isCapital: boolean };
export type Locality = { id: number; countyId: number; name: string; kind: "town" | "village" | "district"; districtNumber: number | null };
export type Holiday = { day: string; name: string };

export type Availability = { id: number; day: string; slotType: SlotType; startTime: string; endTime: string };
export type CalendarBooking = { bookingId: number; day: string; slotType: SlotType; startTime: string; endTime: string; pharmacyId: number; pharmacyName: string };
export type CalendarRequest = { requestId: number; day: string; slotType: SlotType; startTime: string; endTime: string; pharmacyId: number; pharmacyName: string };
export type PharmacistCalendar = { availability: Availability[]; bookings: CalendarBooking[]; pendingRequests: CalendarRequest[]; today: string; horizonEnd: string };

export type NeedStatus = "open" | "pending" | "booked" | "unfilled";
export type Need = {
  id: number; day: string; slotType: SlotType; startTime: string; endTime: string; status: NeedStatus;
  requestId: number | null; bookingId: number | null; pharmacistId: number | null;
  pharmacistName: string | null; pharmacistPhone: string | null; requestNote: string | null;
};
export type PharmacyCalendar = { needs: Need[]; availableLocums: { day: string; available: number }[]; today: string; horizonEnd: string };

export type Candidate = {
  pharmacistId: number; displayName: string; phone: string; hourlyRateHuf: number | null; employmentForm: string | null;
  yearsOfExperience: number | null; isPrivate: boolean; isConnected: boolean; match: "full" | "partial" | "none";
  availabilitySummary: string | null; avgStars: number | null; reviewCount: number; points: number;
};

export type ItemState =
  | "request_pending" | "request_missed" | "request_declined" | "request_withdrawn" | "request_superseded"
  | "booking_upcoming" | "booking_completed" | "booking_cancelled";
export type BookingItem = {
  state: ItemState; requestId: number; bookingId: number | null; needId: number;
  day: string; slotType: SlotType; startTime: string; endTime: string;
  pharmacyId: number; pharmacyName: string; pharmacyPhone: string | null;
  pharmacistId: number; pharmacistName: string; pharmacistPhone: string | null;
  note: string | null; cancelledBy: string | null; createdAt: string;
  canReview: boolean; myReviewStars: number | null; hasConflict: boolean;
};

export type CountyCount = { countyId: number; countyName: string; locums: number };
export type ToplistRow = { rank: number; pharmacistId: number; name: string; area: string; points: number; avgStars: number | null; reviewCount: number };
export type LocumCard = {
  pharmacistId: number; displayName: string; phone: string; hourlyRateHuf: number | null; employmentForm: string | null;
  yearsOfExperience: number | null; area: string; coversMe: boolean; isConnected: boolean; isPrivate: boolean;
  avgStars: number | null; reviewCount: number; points: number; freeDaysNext30: number;
};
export type Review = { stars: number; text: string | null; fromName: string; createdAt: string };
export type LocumDetail = { card: LocumCard; bio: string | null; reviews: Review[]; availability: { day: string; slotType: SlotType; startTime: string; endTime: string }[] };

export type PharmacistProfile = {
  id: number; username: string; displayName: string; phone: string; email: string; notificationEmail: string | null;
  bio: string | null; yearsOfExperience: number | null; isLocum: boolean; isOpenToJob: boolean; isPrivate: boolean;
  hourlyRateHuf: number | null; employmentForm: string | null; qualification: Qualification;
  jobShowExperience: Visibility; jobShowBio: Visibility; jobShowArea: Visibility; jobShowPhone: Visibility; jobShowEmail: Visibility;
};
export type PharmacyProfile = {
  id: number; username: string; displayName: string; phone: string | null; email: string | null; notificationEmail: string | null;
  pharmacyType: "public" | "branch" | "dispensary"; countyId: number; countyName: string; localityId: number | null; localityName: string | null;
  postalCode: string | null; streetAddress: string | null; contactName: string | null;
};
export type AreaItem = { countyId: number; countyName: string; localityId: number | null; localityName: string | null };

export type Thread = { id: number; counterpartId: number; counterpartName: string; counterpartPhone: string | null; lastMessage: string | null; lastMessageAt: string | null; unread: boolean };
export type Message = { id: number; sender: Mode; mine: boolean; body: string; aboutBookingId: number | null; createdAt: string };
export type Notification = { id: number; kind: string; text: string; linkPath: string | null; createdAt: string; read: boolean };
export type Notifications = { unread: number; items: Notification[] };

// ---------------- Hirdetések nyilvános nézete
export type Qualification = "pharmacist" | "assistant";
/** Álláskereső mezőjének láthatósága: mindenki / csak belépettek / senki. */
export type Visibility = "public" | "members" | "hidden";

export type JobPosting = {
  id: number; jobTitle: string; weeklyHours: number; pharmacyName: string; place: string; salaryText: string | null;
  startDate: string; description: string; publishedAt: string; phone: string | null; email: string | null;
};
export type JobSeeker = {
  id: number; name: string; qualification: Qualification; yearsOfExperience: number | null; bio: string | null;
  area: string | null; phone: string | null; email: string | null;
};
export type SaleListingCard = {
  id: number; title: string; pharmacyType: string; place: string; netMonthlyRevenueHuf: number; askingPriceHuf: number | null;
  propertyTenure: string | null; monthlyRentHuf: number | null; includesApartment: boolean; isAnonymous: boolean;
  imageCount: number; publishedAt: string;
};
export type SaleListingDetail = {
  card: SaleListingCard; address: string | null; floorAreaSqm: number | null; staffCount: number | null; openingHours: string | null;
  propertyAreaSqm: number | null; handoverDate: string | null; description: string;
  contactName: string | null; phone: string | null; email: string | null; expiresAt: string;
};
export type ClassifiedAd = {
  id: number; category: string; offerKind: string; title: string; description: string; priceHuf: number | null; place: string;
  contactName: string; successfulDeals: number; imageCount: number; publishedAt: string; phone: string | null; email: string | null;
};
export type ListingCounts = { jobs: number; jobSeekers: number; sales: number; ads: number };
export type SitemapItem = { kind: "job" | "sale" | "ad"; id: number; updatedAt: string };
