const asyncHandler = require('../utils/asyncHandler');
const users = require('../models/userModel');

// Shape matches "me" / "meCaptain" in docs/mock-data.json. Database snake_case is
// converted to the contract's camelCase here, and nowhere else.
exports.getMe = asyncHandler(async (req, res) => {
  const u = req.user.row;
  const locationSet = u.home_lat !== null && u.home_lng !== null;

  const body = {
    id: u.user_id,
    fullName: u.full_name,
    phone: u.phone,
    email: u.email,
    roles: req.user.roles,
    mustChangePassword: req.user.mustChangePassword,
    locationSet,
    location: locationSet
      ? { lat: u.home_lat, lng: u.home_lng, mapsUrl: u.maps_url, addressNote: u.address_note }
      : null,
  };

  if (req.user.roles.includes('captain')) {
    body.licenceExpiresInDays = await users.getLicenceDaysLeft(u.user_id);
  }
  res.json(body);
});
