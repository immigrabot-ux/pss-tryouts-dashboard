/** Where each automatic scorecard number comes from. Shared by the server and the board. */
export const AUTO_SOURCES: Record<string, { label: string; from: string; snapshot?: boolean; money?: boolean }> = {
  new_leads: { label: "New leads this week", from: "Command Center" },
  google_reviews: { label: "New Google reviews this week", from: "Command Center" },
  tryout_signups_week: { label: "Spring tryout sign-ups this week", from: "Tryouts system" },
  tryout_signups_total: { label: "Spring tryout sign-ups, total", from: "Tryouts system" },
  spring_registrations: { label: "Spring 2027 online registrations, total", from: "Website registrations" },
  winter_paid: { label: "Winter players paid", from: "Winter registrations", snapshot: true },
  money_owed: { label: "Money owed on open invoices ($)", from: "QuickBooks invoices", snapshot: true, money: true },
};
