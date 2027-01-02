const { processOverdueDeliveryAlerts } = require("../../../server/jobs/deliveryOverdueMonitor");

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers.authorization || "";
  if (secret && authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ message: "Unauthorized cron request." });
  }
  try {
    const alerted = await processOverdueDeliveryAlerts();
    return res.json({ ok: true, alerted });
  } catch (error) {
    console.error("Vercel delivery overdue cron failed:", error);
    return res.status(500).json({ ok: false, message: "Cron failed." });
  }
};
