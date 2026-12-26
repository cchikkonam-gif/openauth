// OpenAuth — iOS (Swift) client
import Foundation

enum OpenAuth {
    static let baseURL = URL(string: "https://your-openauth-server.example.com")!
    static let appId = "my-app"

    static var deviceId: String {
        let key = "openauth_device_id"
        if let saved = UserDefaults.standard.string(forKey: key) { return saved }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: key)
        return id
    }

    /// Returns nil on success, or an error code like "expired" / "device_limit".
    static func validate(key: String) async -> String? {
        var request = URLRequest(url: baseURL.appendingPathComponent("api/validate"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: [
            "key": key,
            "deviceId": deviceId,
            "appId": appId,
        ])
        do {
            let (data, _) = try await URLSession.shared.data(for: request)
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            if json?["ok"] as? Bool == true { return nil }
            return json?["error"] as? String ?? "unknown"
        } catch {
            return "network_error"
        }
    }
}
