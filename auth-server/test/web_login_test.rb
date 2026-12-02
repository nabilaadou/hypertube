require "json"
require "rack/mock"
require "rack/builder"
require "uri"

ENV.update(
  "AUTH_BASE_URL" => "http://localhost:4567", "SPRING_PUBLIC_URL" => "http://localhost:8080",
  "SPRING_INTERNAL_URL" => "http://localhost:8080", "FRONTEND_ORIGIN" => "http://localhost:3000",
  "AUTH_HANDOFF_SECRET" => "test-secret", "AUTH_SESSION_SECRET" => "test-session-secret-" * 8,
  "GOOGLE_CLIENT_ID" => "test-google-id", "GOOGLE_CLIENT_SECRET" => "test-google-secret",
  "FORTY_TWO_CLIENT_ID" => "test-42-id", "FORTY_TWO_CLIENT_SECRET" => "test-42-secret"
)
app, = Rack::Builder.parse_file(File.expand_path("../config.ru", __dir__))

module FakeWebProvider
  def fetch_access_token
    Object.new
  end

  def auth_hash
    OmniAuth::AuthHash.new(provider: options.name, uid: "test-user", info: { name: "Test User", email: "test@example.invalid" })
  end
end
OmniAuth::Strategies::GoogleOauth2.prepend(FakeWebProvider)
OmniAuth::Strategies::Marvin.prepend(FakeWebProvider)
AuthServer.class_eval do
  def create_login_handoff(_identity)
    "7d87e5dc-cf71-421f-9e7c-853155898d67"
  end
end

def cookie_for(response, previous = nil)
  Array(response["set-cookie"]).flat_map { |value| value.split("\n") }
    .find { |value| value.start_with?("hypertube_provider_test=") }&.split(";", 2)&.first || previous
end

request = Rack::MockRequest.new(app)
base = "http://localhost:4567"
host = { "HTTP_HOST" => "localhost:4567" }
%w[google_oauth2 marvin].each do |provider|
  %w[success cancelled invalid_state].each do |scenario|
    providers = request.get("#{base}/auth/providers", **host)
    csrf = JSON.parse(providers.body).fetch("csrfToken")
    cookie = cookie_for(providers)
    start = request.post("#{base}/auth/#{provider}", **host, "HTTP_COOKIE" => cookie,
                         params: { "authenticity_token" => csrf, "web_login" => "true" })
    raise "provider start failed" unless start.status == 302
    cookie = cookie_for(start, cookie)
    state = URI.decode_www_form(URI(start["location"]).query).to_h.fetch("state")
    params = scenario == "cancelled" ? { error: "access_denied", state: state } : { code: "test", state: scenario == "invalid_state" ? "bad" : state }
    callback = request.get("#{base}/auth/#{provider}/callback?#{URI.encode_www_form(params)}", **host,
                           "HTTP_COOKIE" => cookie, "HTTP_REFERER" => "https://provider.example/")
    target = URI(callback["location"] || "")
    raise "unsafe callback target" unless callback.status == 303 && target.origin == "http://localhost:3000"
    if scenario == "success"
      raise "missing handoff" unless target.path == "/auth/callback" && URI.decode_www_form(target.query).to_h["code"] == "7d87e5dc-cf71-421f-9e7c-853155898d67"
      raise "missing browser proof" unless Array(callback["set-cookie"]).any? { |value| value.include?("hypertube_login_proof=") && value.match?(/httponly/i) }
    else
      raise "failure did not return to login" unless target.path == "/login" && URI.decode_www_form(target.query).to_h.key?("oauth_error")
    end
    puts "#{provider}: #{scenario} browser callback passed"
  end
end
