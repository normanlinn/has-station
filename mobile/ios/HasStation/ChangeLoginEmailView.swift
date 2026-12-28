import SwiftUI

/// Changes the email a person signs in with: a code goes to the new address, and entering it ends every session.
struct ChangeLoginEmailView: View {
    @EnvironmentObject private var session: Session
    var finished: () -> Void
    @State private var email = ""
    /// The address the code was sent to; nil before the first code.
    @State private var sentTo: String?
    @State private var code = ""
    @State private var problem = ""
    @State private var busy = false
    @FocusState private var focus: Field?
    private enum Field { case email, code }

    init(sentTo: String? = nil, finished: @escaping () -> Void) {
        self.finished = finished
        _sentTo = State(initialValue: sentTo)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let sentTo { enterCode(sentTo) } else { enterEmail }
                Notice(text: problem, error: true)
            }
            .card()
            .padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(PageBackground())
        .navigationTitle("Change login email").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(busy)
        .interactiveDismissDisabled(busy)
        .disabled(busy)
    }

    @ViewBuilder private var enterEmail: some View {
        Text("Enter your new login email. We will send a 6-digit code to it.").font(.subheadline).foregroundColor(.muted)
        TextField("New login email", text: $email)
            .textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            .focused($focus, equals: .email).submitLabel(.send).onSubmit { if !address.isEmpty { Task { await send(address) } } }
            .modifier(InputBox())
        Button { Task { await send(address) } } label: { label("Send code") }.buttonStyle(FilledButton()).disabled(address.isEmpty)
        after
    }

    @ViewBuilder private func enterCode(_ sent: String) -> some View {
        Text("We sent a 6-digit code to \(sent). It can take a minute to arrive. Check spam too.").font(.subheadline).foregroundColor(.muted)
        TextField("000000", text: $code)
            .font(.system(size: 34, weight: .bold, design: .monospaced)).multilineTextAlignment(.center)
            .keyboardType(.numberPad).textContentType(.oneTimeCode).focused($focus, equals: .code).modifier(InputBox()).accessibilityLabel("6-digit code")
            .onChange(of: code) { text in
                let digits = String(text.filter { $0.isASCII && $0.isNumber }.prefix(6))
                if digits != text { code = digits }
            }
        Button { Task { await verify() } } label: { label("Change login email") }.buttonStyle(FilledButton()).disabled(code.count != 6)
        after
        Button("Send a new code") { Task { await send(sent) } }.buttonStyle(OutlineButton())
        Button("Use a different email") { sentTo = nil; code = ""; problem = "" }.frame(maxWidth: .infinity, minHeight: 44)
    }

    private var after: some View {
        Text("After the change you will be signed out. Sign in again with the new email and your current password.").font(.footnote).foregroundColor(.muted)
    }

    @ViewBuilder private func label(_ text: String) -> some View { if busy { ProgressView().tint(.white) } else { Text(text) } }
    private var address: String { email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

    private func send(_ address: String) async {
        busy = true
        problem = ""
        do {
            try await API.shared.json("/profile-api/login-email/code", body: ["email": address])
            sentTo = address
            code = ""
        } catch { problem = error.localizedDescription }
        busy = false
        if problem.isEmpty { focus = .code }
    }

    private func verify() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let reply = try await API.shared.json("/profile-api/login-email/verify", body: ["code": code])
            let changed = reply["email"] as? String ?? sentTo ?? ""
            finished()
            await session.signOut()
            session.returnToSignIn("Your login email is changed. Sign in with \(changed).", email: changed)
        } catch { problem = error.localizedDescription }
    }
}
