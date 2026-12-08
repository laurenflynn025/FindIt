// Turns a report document from the database into the shape the rest of the
// app uses: string ids, plus latitude/longitude/dateString for views and JSON.
// Shared by data/reports.js, data/matches.js and data/claims.js.

export const formatReport = (report) => {
  if (!report) {
    return null;
  }
  const [longitude, latitude] = report.location.coordinates;
  return {
    ...report,
    _id: report._id.toString(),
    userId: report.userId.toString(),
    latitude,
    longitude,
    dateString: report.date.toISOString().slice(0, 10)
  };
};
