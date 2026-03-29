const { asyncHandler } = require("../../utils/controllerHelpers");
const { buildDashboardData } = require("../../services/dashboardService");

// Controller for rendering the dashboard with aggregated data and statistics.
exports.showDashboard = asyncHandler(async (req, res) => {
  const dashboardData = await buildDashboardData();

  return res.render("dashboard/index", {
    username: req.session.username,
    ...dashboardData,
  });
});
