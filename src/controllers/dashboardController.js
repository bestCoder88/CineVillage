const { asyncHandler } = require("../utils/controllerHelpers");
const { buildDashboardData } = require("../services/dashboardService");

exports.showDashboard = asyncHandler(async (req, res) => {
  const dashboardData = await buildDashboardData();

  return res.render("dashboard/index", {
    username: req.session.username,
    ...dashboardData,
  });
});
