const config = require("../config");

function deliveryFee(subtotal) {
  return subtotal >= config.FREE_DELIVERY_ABOVE ? 0 : config.DELIVERY_FEE;
}

const money = (n) => Math.round(n * 100) / 100;

module.exports = { deliveryFee, money };
