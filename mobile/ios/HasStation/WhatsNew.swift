import SwiftUI

/// What a version added, with a picture each: shown once after the app was updated, and again from
/// Profile. Write the pages of the next version in `releases`; a version without pages shows nothing.
/// The pictures (Assets.xcassets/WhatsNew*) are screenshots of the demo pages, with made-up content only.
@MainActor
final class WhatsNew: ObservableObject {
    static let shared = WhatsNew()

    struct Page: Identifiable {
        enum Picture {
            case screen(String)
            /// A notification as the iPhone shows it, over a screen.
            case notification(title: String, body: String, over: String)
        }
        /// Who can use what the page is about.
        enum Audience { case everyone, jetBridge, config }
        let id: Int
        let picture: Picture
        let title: String
        let text: String
    }

    @Published var isOpen = false
    private(set) var pages: [Page] = []

    private static let seenKey = "whatsnew-seen"

    nonisolated static var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }

    /// In the iPhone's own language: Chinese, or English for every other one.
    static var chinese: Bool { Locale.preferredLanguages.first?.hasPrefix("zh") ?? false }

    /// Comes up by itself once for each version.
    func showOnce(to session: Session) {
        #if DEBUG
        if Demo.screen != nil { return }
        #endif
        if UserDefaults.standard.string(forKey: Self.seenKey) != Self.version { show(to: session) }
    }

    func show(to session: Session) {
        pages = Self.pages(for: Self.version, session: session)
        isOpen = !pages.isEmpty
    }

    /// Called when the pages are really on screen.
    func seen() { UserDefaults.standard.set(Self.version, forKey: Self.seenKey) }

    static func hasPages(for session: Session) -> Bool { !pages(for: version, session: session).isEmpty }

    private static func pages(for version: String, session: Session) -> [Page] {
        let mine = (releases[version] ?? []).filter { entry in
            switch entry.audience {
            case .everyone: return true
            case .jetBridge: return session.canUsePBB
            case .config: return session.canConfigure
            }
        }
        return mine.enumerated().map { index, entry in
            let words = chinese ? entry.zh : entry.en
            return Page(id: index, picture: entry.picture, title: words.title, text: words.text)
        }
    }

    private struct Words { let title: String, text: String }
    private struct Entry {
        let audience: Page.Audience
        let picture: Page.Picture
        let en: Words
        let zh: Words
    }

    private static let releases: [String: [Entry]] = ["1.0.1": version101]

    private static let version101: [Entry] = [
        Entry(audience: .everyone, picture: .screen("WhatsNewHome"),
              en: Words(title: "A new Home", text: "The sky follows the time of day: morning, afternoon and evening. The buttons you see depend on your access."),
              zh: Words(title: "全新的 Home", text: "背景会随早上、下午和晚上变化。看到哪些按钮，取决于你的权限。")),
        Entry(audience: .jetBridge, picture: .screen("WhatsNewJetBridge"),
              en: Words(title: "Jet Bridge: answer without scrolling", text: "The photo, the question and YES / NO fit on one screen. The steps at the top show what is left to do."),
              zh: Words(title: "Jet Bridge 不用往下拉", text: "照片、题目和 YES / NO 都在一个画面里。上面的步骤显示还剩什么没做。")),
        Entry(audience: .jetBridge, picture: .notification(title: "PBB not signed · XX12 Arrival", body: "Your Driver checklist is still open. Finish it and sign.", over: "WhatsNewHome"),
              en: Words(title: "A reminder to sign", text: "If your checklist is still not signed 30 minutes after the flight, you get a notification. Notifications must be on."),
              zh: Words(title: "忘记签字会提醒", text: "航班起飞或到达 30 分钟后，如果你的 checklist 还没签，会收到通知。要先打开通知才收得到。")),
        Entry(audience: .config, picture: .screen("WhatsNewModify"),
              en: Words(title: "Change the flights of a day", text: "Open Config, then Modify Flights, and tap a day to see its flights. If you may change them, tap Save changes when you are done."),
              zh: Words(title: "修改某一天的航班", text: "打开 Config 里的 Modify Flights，点日期就能看到当天的航班。有权限的人可以修改，改完要点 Save changes。")),
        Entry(audience: .everyone, picture: .screen("WhatsNewWorkspace"),
              en: Words(title: "Workspace in groups", text: "Everything you can open is sorted into groups. Tap a page to open it at full width."),
              zh: Words(title: "Workspace 分组显示", text: "你能打开的页面都按组排好。点一个就会全宽打开。")),
        Entry(audience: .everyone, picture: .screen("WhatsNewProfile"),
              en: Words(title: "Your Profile", text: "Change your photo, nickname, password and login email here. What's New is here too, to read this again."),
              zh: Words(title: "你的 Profile", text: "在这里修改头像、nickname、密码和登录邮箱。想再看一遍这些介绍，也在这里点 What's New。")),
    ]
}

struct WhatsNewView: View {
    let pages: [WhatsNew.Page]
    let close: () -> Void
    @State private var current = 0

    private let chinese = WhatsNew.chinese
    private var isLast: Bool { current >= pages.count - 1 }

    var body: some View {
        VStack(spacing: 0) {
            header
            TabView(selection: $current) {
                ForEach(pages) { page in
                    WhatsNewPage(page: page).tag(page.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            dots
            Button(buttonTitle) {
                if isLast { close() } else { withAnimation { current += 1 } }
            }
            .buttonStyle(FilledButton())
            .padding(.horizontal, 24)
            .padding(.bottom, 14)
        }
        .background(PageBackground())
        #if DEBUG
        .onAppear { if let last = Demo.step.last, let number = Int(String(last)) { current = number } }
        #endif
    }

    private var buttonTitle: String {
        if isLast { return chinese ? "开始使用" : "Done" }
        return chinese ? "下一个" : "Next"
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 3) {
                Text("HAS-Station " + WhatsNew.version).font(.caption.weight(.semibold)).foregroundColor(.muted)
                Text(chinese ? "新功能" : "What's New").font(.title2.bold()).foregroundColor(.navy)
            }
            Spacer()
            Button(action: close) {
                Image(systemName: "xmark").font(.system(size: 14, weight: .bold)).foregroundColor(.navy)
                    .frame(width: 34, height: 34)
                    .background(Circle().fill(Color.white.opacity(0.7)))
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(chinese ? "关闭" : "Close")
        }
        .padding(.leading, 24)
        .padding(.trailing, 14)
        .padding(.top, 18)
    }

    private var dots: some View {
        HStack(spacing: 7) {
            ForEach(pages) { page in
                Capsule().fill(page.id == current ? Color.navy : Color.navy.opacity(0.2))
                    .frame(width: page.id == current ? 20 : 7, height: 7)
            }
        }
        .animation(.easeOut(duration: 0.2), value: current)
        .accessibilityHidden(true)
        .padding(.bottom, 16)
    }
}

private struct WhatsNewPage: View {
    let page: WhatsNew.Page

    var body: some View {
        VStack(spacing: 0) {
            picture
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding(.vertical, 16)
            VStack(spacing: 8) {
                Text(page.title).font(.system(size: 20, weight: .bold))
                Text(page.text).font(.system(size: 15)).lineSpacing(3)
            }
            .foregroundColor(.navy)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .frame(height: 124, alignment: .top)
            .padding(.horizontal, 26)
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder private var picture: some View {
        switch page.picture {
        case .screen(let name):
            phone(name)
        case .notification(let title, let body, let screen):
            phone(screen, dimmed: true)
                .overlay {
                    GeometryReader { area in
                        banner(title, body, width: area.size.width * 1.2)
                            .position(x: area.size.width / 2, y: area.size.height * 0.2)
                    }
                }
        }
    }

    private func phone(_ name: String, dimmed: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        return Image(name)
            .resizable()
            .scaledToFit()
            .overlay(Color.black.opacity(dimmed ? 0.4 : 0))
            .clipShape(shape)
            .overlay(shape.strokeBorder(Color.white, lineWidth: 2))
            .shadow(color: Color.navy.opacity(0.3), radius: 14, y: 6)
            .accessibilityHidden(true)
    }

    /// Wider than the phone, so that its text is easy to read.
    private func banner(_ title: String, _ body: String, width: CGFloat) -> some View {
        HStack(spacing: width * 0.04) {
            Image(systemName: "bell.badge.fill")
                .font(.system(size: width * 0.07, weight: .semibold))
                .foregroundColor(.white)
                .frame(width: width * 0.14, height: width * 0.14)
                .background(RoundedRectangle(cornerRadius: width * 0.035, style: .continuous).fill(Color.navy))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: width * 0.052, weight: .bold)).lineLimit(1)
                Text(body).font(.system(size: width * 0.048)).lineLimit(2)
            }
            .foregroundColor(.navy)
            .minimumScaleFactor(0.7)
            Spacer(minLength: 0)
        }
        .padding(width * 0.04)
        .frame(width: width)
        .background(RoundedRectangle(cornerRadius: width * 0.075, style: .continuous).fill(Color.white))
        .shadow(color: .black.opacity(0.35), radius: 12, y: 6)
        .accessibilityHidden(true)
    }
}
