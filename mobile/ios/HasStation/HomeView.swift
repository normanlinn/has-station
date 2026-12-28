import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab
    @Binding var showEmergency: Bool
    var openRequest: () -> Void
    @Environment(\.tabShown) private var shown
    @StateObject private var inbox = Inbox()
    @State private var showInbox = false
    @State private var configuring: Workspace?
    @Environment(\.scenePhase) private var phase
    @State private var part = DayPart.now
    @State private var today = Date()

    var body: some View {
        NavigationStack {
            page
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(isPresented: $showEmergency) { EPNView() }
        }
    }

    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Image("Logo").resizable().scaledToFit().frame(width: 104).accessibilityLabel("HAS-Station")
                    Spacer()
                    WorkspaceMenu(pill: true)
                    if session.profileReply?.state == "ready" { bell }
                    ProfileButton(size: 46)
                }
                PreviewPicker()
                if !session.profileError.isEmpty { LoadProblem(text: session.profileError) { Task { await session.loadProfile() } } }
                if session.profileReply?.state == "external" { Notice(text: "External employee account. Please use has-station.com in your browser.").card() }
                greeting.padding(.top, 44).padding(.bottom, 26)
                buttons
            }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 10)
        }
        // Without a navigation bar a scrolled page would run under the clock.
        .clipped()
        .refreshable { await session.loadProfile(); await session.loadAccess(); await inbox.load() }
        .sheet(item: $configuring) { scope in NavigationStack { FlightConfigView(scope: scope, inSheet: true) } }
        .task(id: "\(session.profileReply?.state ?? "")|\(shown)") { if shown, session.profileReply?.state == "ready" { await inbox.load() } }
        .sheet(isPresented: $showInbox) { NotificationsView(inbox: inbox, openRequests: openRequest) }
        .background(PageBackground())
        // The app may stay open from morning to night.
        .onReceive(Timer.publish(every: 60, on: .main, in: .common).autoconnect()) { _ in refreshTime() }
        .onAppear(perform: refreshTime)
        .onChange(of: phase) { if $0 == .active { refreshTime() } }
    }

    private var bell: some View {
        let count = inbox.unread + inbox.waiting
        return Button { showInbox = true } label: {
            Image(systemName: "bell.fill").font(.title3).foregroundColor(.navy).frame(width: 44, height: 44)
                .overlay(alignment: .topTrailing) {
                    if count > 0 { Text(count > 99 ? "99+" : "\(count)").font(.caption2.bold()).foregroundColor(.white).padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18).background(Color.bad, in: Capsule()) }
                }
        }
        .accessibilityLabel(count > 0 ? "Notifications, \(count) new" : "Notifications")
    }

    private func refreshTime() {
        today = Date()
        part = DayPart.now
    }

    private var greeting: some View {
        let name = session.profile?.shortName ?? ""
        return VStack(alignment: .leading, spacing: 4) {
            // A name that doesn't fit beside the greeting goes whole on a line of its own, smaller if it must.
            ViewThatFits(in: .horizontal) {
                Text(name.isEmpty ? part.greeting : "\(part.greeting), \(name)").lineLimit(1)
                VStack(alignment: .leading, spacing: 0) {
                    Text(name.isEmpty ? part.greeting : "\(part.greeting),").lineLimit(1).minimumScaleFactor(0.6)
                    if !name.isEmpty { Text(name).lineLimit(1).minimumScaleFactor(0.6) }
                }
            }
            .font(.title.bold())
            Text(today.formatted(.dateTime.month(.wide).day().year().locale(Locale(identifier: "en_US")))).font(.subheadline.weight(.medium))
        }
        .foregroundColor(.navy).padding(.horizontal, 6)
        .accessibilityElement(children: .combine)
    }

    /// An Agent sees only Jet Bridge here. CSA is the older name of Agent.
    private var buttons: some View {
        let agent = ["Agent", "CSA"].contains(session.previewRole?.name ?? session.profile?.position ?? "") && session.canUsePBB
        return HomeButtons(pbb: session.canUsePBB ? { tab = .pbb } : nil,
                           request: session.canUseRequest && !agent ? openRequest : nil,
                           config: session.canConfigure && !agent ? { configuring = session.workspace } : nil,
                           emergency: session.canUseEPN && !agent ? { showEmergency = true } : nil)
    }
}

/// Chooses the account that Emergency contacts and Checklist show.
struct WorkspaceMenu: View {
    @EnvironmentObject private var session: Session
    /// On Home: a glass capsule.
    var pill = false

    var body: some View {
        if pill { chooser.foregroundColor(Color(hex: 0x132744)).padding(.horizontal, 15).background { AccountGlass().padding(.vertical, 3) } } else { chooser }
    }

    @ViewBuilder private var chooser: some View {
        if let current = session.workspace {
            if session.workspaces.count > 1 {
                Menu {
                    ForEach(session.workspaces, id: \.self) { option in
                        Button { Task { await session.choose(option) } } label: {
                            if option == current { Label(option.label, systemImage: "checkmark") } else { Text(option.label) }
                        }
                    }
                } label: {
                    HStack(spacing: 4) { Text(current.label); Image(systemName: "chevron.down").font(.caption2.bold()) }.font(.subheadline.weight(.semibold)).lineLimit(1).fixedSize().frame(minHeight: 44)
                }
                .accessibilityLabel("Switch account, \(current.label)")
            } else { Text(current.label).font(.subheadline.weight(pill ? .semibold : .regular)).foregroundColor(.navy).frame(minHeight: pill ? 44 : nil) }
        }
    }
}
