function requireAuth(req, res, next) {
  // Development-only auth bypass for local testing. Remember to delete before deployment.
  // const bypassAuth =
  //   process.env.NODE_ENV !== "production" &&
  //   process.env.BYPASS_AUTH === "true";

  // if (bypassAuth) {
  //   req.session.userId = req.session.userId || "dev-user";
  //   req.session.username = req.session.username || "Developer";
  //   req.session.role = req.session.role || "manager";
  //   return next();
  // }

  if (!req.session || !req.session.userId) {
    return res.redirect("/login");
  }

  next();
}

module.exports = requireAuth;
