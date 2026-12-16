// Runs when a page opens ("load") and when data changes ("refresh").
function handle({ page, data }) {
  if (page !== "dashboard") return;
  const names = data.front;
  return {
    target: "front",
    text: names
      ? names.join(", ") || "Nobody fronting"
      : "Allow front access to see names.",
  };
}
