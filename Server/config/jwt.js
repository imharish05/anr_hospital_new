'use strict';
const jwt = require('jsonwebtoken');

// Every token says what it is for. An access token cannot be traded at /auth/refresh,
// and a 30-day refresh token cannot be used as a Bearer token on the API.
// Tokens issued before this claim existed carry no `tokenUse` and stay valid until
// they expire, so nobody is logged out by the upgrade.
const TOKEN_USE_ACCESS = 'access';
const TOKEN_USE_REFRESH = 'refresh';

const stripJwtFields = ({ iat, exp, nbf, jti, tokenUse, ...rest } = {}) => rest;

const signAccessToken = (payload) =>
  jwt.sign({ ...stripJwtFields(payload), tokenUse: TOKEN_USE_ACCESS }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '15m' });

const signRefreshToken = (payload) =>
  jwt.sign({ ...stripJwtFields(payload), tokenUse: TOKEN_USE_REFRESH }, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, { expiresIn: '30d' });

const verifyAccessToken = (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded.tokenUse === TOKEN_USE_REFRESH) throw new Error('Refresh token cannot be used as an access token');
  return decoded;
};

const verifyRefreshToken = (token) => {
  const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
  if (decoded.tokenUse === TOKEN_USE_ACCESS) throw new Error('Access token cannot be used as a refresh token');
  return decoded;
};

// Short-lived token issued after OTP verification — allows one password reset (10 min)
const signResetToken = (payload) =>
  jwt.sign({ ...payload, purpose: 'password_reset' }, process.env.JWT_SECRET, { expiresIn: '10m' });

const verifyResetToken = (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded.purpose !== 'password_reset') throw new Error('Invalid token purpose');
  return decoded;
};

// Mobile App 10-year Access Token
const signMobileToken = (payload) =>
  jwt.sign({ ...stripJwtFields(payload), tokenUse: TOKEN_USE_ACCESS }, process.env.JWT_SECRET, { expiresIn: '3650d' });

const signToken = (payload) => signAccessToken(payload);
const verifyToken = (token) => verifyAccessToken(token);

module.exports = {
  signAccessToken,
  signRefreshToken,
  signMobileToken,
  verifyAccessToken,
  verifyRefreshToken,
  signResetToken,
  verifyResetToken,
  signToken,
  verifyToken
};
