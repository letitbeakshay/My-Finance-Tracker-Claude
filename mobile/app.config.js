// Adds settings to app.json that depend on where the build is going.
// EXPO_BASE_URL: the web build is served from a sub-path (the deploy sets /preview); empty for phones and local work.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || '' },
})
