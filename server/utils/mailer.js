const { Resend } = require("resend");

let resendClient;

function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM?.trim());
}

function getResendClient() {
  if (!isEmailConfigured()) {
    throw new Error("Resend email delivery is not configured.");
  }
  resendClient ||= new Resend(process.env.RESEND_API_KEY.trim());
  return resendClient;
}

async function sendNotificationEmail(options, client) {
  const { to, subject, text, developmentLink } = options || {};
  if (!to || !subject || !text) {
    return {
      sent: false,
      configured: isEmailConfigured(),
      reason: "Recipient, subject, and message are required.",
    };
  }

  if (!isEmailConfigured()) {
    const developmentLinkLogged =
      process.env.NODE_ENV === "development" && Boolean(developmentLink);
    if (developmentLinkLogged) {
      console.info(`[Development email link] ${developmentLink}`);
    }
    return {
      sent: false,
      configured: false,
      developmentLinkLogged,
      reason: "Email provider (RESEND_API_KEY, RESEND_FROM) is not configured.",
    };
  }

  try {
    const { data, error } = await (client || getResendClient()).emails.send({
      from: process.env.RESEND_FROM.trim(),
      to,
      subject,
      text,
    });
    if (error || !data?.id) {
      console.error("Email delivery failed:", error?.message || "Provider returned no email ID.");
      return { sent: false, configured: true, reason: "Email delivery failed." };
    }
    return { sent: true, configured: true };
  } catch (err) {
    console.error("Email delivery failed:", err.message);
    return { sent: false, configured: true, reason: "Email delivery failed." };
  }
}

module.exports = {
  isEmailConfigured,
  sendNotificationEmail,
};
