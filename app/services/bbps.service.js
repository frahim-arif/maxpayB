const axios = require("axios");
const { generateEkoHeaders } = require("../utils/ekoAuth");
const { generateRequestHash } = require("../utils/requestHash");

/* ==========================
   Get Categories
========================== */

exports.getCategories = async () => {

  const response = await axios.get(

    `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps/categories`,

    {
      headers: generateEkoHeaders(),

      params: {
        initiator_id: process.env.EKO_INITIATOR_ID,
        user_code: process.env.EKO_USER_CODE,
      },
    }

  );

  return response.data;

};


/* ==========================
   Get Operators
========================== */

exports.getOperators = async (
  category,
  location = ""
) => {

  const response = await axios.get(

    `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps/operators`,

    {
      headers: generateEkoHeaders(),

      params: {
        initiator_id: process.env.EKO_INITIATOR_ID,
        user_code: process.env.EKO_USER_CODE,
        category,
        location,
      },
    }

  );

  return response.data;

};


/* ==========================
   Get Operator Parameters
========================== */

exports.getOperatorParams = async (
  operatorId
) => {

  const response = await axios.get(

    `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps/operators/${operatorId}`,

    {
      headers: generateEkoHeaders(),

      params: {
        initiator_id: process.env.EKO_INITIATOR_ID,
        user_code: process.env.EKO_USER_CODE,
      },
    }

  );

  return response.data;

};


/* ==========================
   Fetch Bill
========================== */

exports.fetchBill = async (body) => {

  const response = await axios.post(

    `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps/fetch`,

    body,

    {
      headers: generateEkoHeaders(),
    }

  );

  return response.data;

};


/* ==========================
   Pay Bill
========================== */

exports.payBill = async (body) => {

  const request_hash = generateRequestHash(

    body.utility_acc_no,
    body.amount,
    process.env.EKO_USER_CODE

  );

  const headers = {

    ...generateEkoHeaders(),

    request_hash,

  };

  const response = await axios.post(

    `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps`,

    body,

    {
      headers,
    }

  );

  return response.data;

};


/* ==========================
   Transaction Inquiry
========================== */

exports.transactionInquiry = async (
  transactionId
) => {

  const response = await axios.get(

    `${process.env.EKO_BASE_URL}/v3/tools/reference/transaction/${transactionId}`,

    {
      headers: generateEkoHeaders(),

      params: {

        initiator_id:
          process.env.EKO_INITIATOR_ID,

        user_code:
          process.env.EKO_USER_CODE,

      },

    }

  );

  return response.data;

};