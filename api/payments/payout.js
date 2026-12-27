import { handleAdminPayout } from "../../server/payment/payoutHandler.js";

export default async function handler(req, res) {
  return handleAdminPayout(req, res);
}
