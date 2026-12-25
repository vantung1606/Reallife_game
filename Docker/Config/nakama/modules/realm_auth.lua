-- The REALM API is the only identity authority. Nakama accepts a one-time ticket and nothing else.
local nk = require("nakama")

local function authenticate_custom(context, payload)
  local body = nk.json_encode({ ticket = payload.account.id })
  local headers = { ["Content-Type"] = "application/json", ["X-Internal-Key"] = context.env["REALM_INTERNAL_KEY"] }
  local ok, code, _, response = pcall(nk.http_request, context.env["REALM_API_URL"] .. "/internal/realtime/redeem", "POST", headers, body, 3000)
  if not ok or code ~= 200 then
    nk.logger_warn("realtime ticket rejected")
    error({ "Invalid ticket", 16 })
  end
  local character = nk.json_decode(response).data
  payload.account.id = character.characterId
  payload.username = "c_" .. string.gsub(character.characterId, "-", "")
  payload.create = true
  return payload
end
nk.register_req_before(authenticate_custom, "AuthenticateCustom")

-- SessionRefresh is off so that logout, bans and password changes end realtime access when the
-- 15-minute token expires; the client then asks the API for a new ticket.
local function disabled() error({ "Disabled", 7 }) end
for _, name in ipairs({
  "AuthenticateApple", "AuthenticateDevice", "AuthenticateEmail", "AuthenticateFacebook", "AuthenticateFacebookInstantGame",
  "AuthenticateGameCenter", "AuthenticateGoogle", "AuthenticateSteam",
  "LinkApple", "LinkCustom", "LinkDevice", "LinkEmail", "LinkFacebook", "LinkFacebookInstantGame", "LinkGameCenter", "LinkGoogle", "LinkSteam",
  "SessionRefresh", "WriteStorageObjects", "DeleteStorageObjects", "WriteLeaderboardRecord", "WriteTournamentRecord", "UpdateAccount"
}) do nk.register_req_before(disabled, name) end
