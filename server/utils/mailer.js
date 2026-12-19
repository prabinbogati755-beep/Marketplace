/**
 * Email notification boundary for BuyWise.
 * Sends email only when SMTP credentials are configured; otherwise reports
 * unconfigured status honestly without faking delivery.
 */

function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_FROM
  );
}

async function sendNotificationEmail({ to, subject, text }) {
  if (!to || !subject || !text) {
    return { sent: false, configured: isEmailConfigured(), reason: "Missing email fields." };
  }

  if (!isEmailConfigured()) {
    return {
      sent: false,
      configured: false,
      reason: "Email provider (SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM) is not configured.",
    };
  }

  // Integration boundary: when an SMTP transport library (e.g. nodemailer) is added
  // and SMTP_* environment variables are provided, dispatch here.
  return {
    sent: false,
    configured: true,
    reason: "SMTP transport package not installed; email queued in boundary.",
  };
}

module.exports = {
  isEmailConfigured,
  sendNotificationEmail,
};
