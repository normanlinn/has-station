import SwiftUI

/// Passkeys saved for this account, and the emailed link that changes the password.
struct SecurityView: View {
    @EnvironmentObject private var session: Session
    @State private var passkeys: [JSON]?
    @State private var message = ""
    @State private var problem = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var removing: JSON?
    /// Signs in with only a password and has no Face ID on this iPhone yet.
    @State private var offersFaceID = false
    @State private var askingPassword = false
    @State private var password = ""

    var body: some View {
        Form {
            if offersFaceID { faceID } else { passkeyList }
            Section {
                Button("Email me a password link") { Task { await sendLink() } }
            } header: { Text("Password") } footer: { Text("We will send a link to set or change your password to your login email.") }
            if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false; await load() } } } }
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if !message.isEmpty { Notice(text: message) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Sign-in & security").navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .alert("Enter your password", isPresented: $askingPassword) {
            SecureField("Password", text: $password).textContentType(.password)
            Button("Cancel", role: .cancel) { password = "" }
            Button("Continue") {
                let entered = password
                password = ""
                Task { await perform { try await setUp(entered) } }
            }
        } message: { Text("To confirm it's you before Face ID is set up.") }
        .confirmationDialog("Remove this passkey? Other signed-in devices will need to verify again.", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { passkey in
            Button("Remove", role: .destructive) { Task { await perform { _ = try await API.shared.load("/auth-api/credentials/remove", body: ["id": passkey.id]); await load(); message = "Passkey removed." } } }
        }
    }

    private var faceID: some View {
        Section {
            Button { Task { await perform { try await startFaceID() } } } label: { Label("Set up Face ID on this iPhone", systemImage: "faceid") }
        } header: { Text("Face ID") } footer: { Text("Next time you can sign in with Face ID instead of your password.") }
    }

    /// Straight to Face ID shortly after signing in with the password; later the password is asked first.
    private func startFaceID() async throws {
        if try await session.status().passwordEnrollmentAllowed == true { try await setUp(nil) } else { askingPassword = true }
    }

    private func setUp(_ entered: String?) async throws {
        guard entered?.isEmpty != true else { return }
        do { try await session.setUpFaceID(password: entered) }
        catch let error as APIError where error.code?.contains("INVALID_PASSWORD") == true || error.code?.contains("INVALID_LOGIN_CREDENTIALS") == true { throw APIError(message: "Your password is not correct.") }
        await load()
        message = "Face ID is set up. You can use it the next time you sign in."
    }

    private var passkeyList: some View {
        Section {
            if passkeys == nil, problem.isEmpty { ProgressView() }
            ForEach(passkeys ?? []) { passkey in
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(passkey.name.text).foregroundColor(.navy)
                        Text("Added \(day(passkey.created)) · " + (passkey.lastUsed.exists ? "Last used \(day(passkey.lastUsed))" : "Not used yet")).font(.footnote).foregroundColor(.muted)
                    }
                    Spacer()
                    if (passkeys?.count ?? 0) > 1 { Button("Remove", role: .destructive) { removing = passkey }.buttonStyle(.borderless) }
                }
            }
            Button("Add this iPhone") { Task { await perform { try await session.addPasskey(); await load(); message = "Passkey added." } } }
        } header: { Text("Passkeys") } footer: { Text("Each phone, computer, or security key can have its own passkey. The last one cannot be removed.") }
    }

    private func day(_ value: JSON) -> String {
        let date = value.raw is NSNumber ? Date(timeIntervalSince1970: Double(value.int) / 1000) : ServerDate.parse(value.text)
        return date.map { $0.formatted(date: .abbreviated, time: .omitted) } ?? ""
    }

    private func load() async {
        if let state = try? await session.status() { offersFaceID = state.passwordOnly == true && !session.hasFaceID(state) }
        if offersFaceID { problem = ""; return }
        do { passkeys = try await API.shared.load("/auth-api/credentials").credentials.list; problem = "" }
        catch { if !Task.isCancelled { show(error) } }
    }

    private func sendLink() async {
        await perform {
            try await session.sendPasswordLink()
            message = "Check your inbox and spam folder for a link to change your password."
        }
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do { try await work() } catch { show(error) }
    }

    private func show(_ error: Error) {
        if error is Passkey.Cancelled { return }
        if let code = (error as? APIError)?.code { needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(code) }
        problem = error.localizedDescription
    }
}
