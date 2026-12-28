import SwiftUI

/// The time of day on this iPhone: the greeting and the sky behind Home.
enum DayPart: String {
    case morning, afternoon, evening

    static var now: DayPart {
        #if DEBUG
        if let shown = DayPart(rawValue: Demo.sky ?? Demo.step.replacingOccurrences(of: "login", with: "")) { return shown }
        #endif
        switch Calendar.current.component(.hour, from: Date()) {
        case 5..<12: return .morning
        case 12..<18: return .afternoon
        default: return .evening
        }
    }

    var greeting: String { "Good " + rawValue }
    /// The picture in Assets.
    var sky: String { "Sky" + rawValue.capitalized }
}

/// Frosted glass with a white rim, from the Glass Button Set (small-glass-button.svg).
struct FrostedGlass: View {
    var radius: CGFloat = 20
    private let fill = LinearGradient(stops: [Gradient.Stop(color: Color(hex: 0xF7FBFF).opacity(0.8), location: 0), Gradient.Stop(color: Color(hex: 0xEDF3FC).opacity(0.75), location: 0.48), Gradient.Stop(color: Color(hex: 0xDCE9F8).opacity(0.8), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        ZStack {
            shape.fill(Color(hex: 0x315E94).opacity(0.18)).offset(y: 4).blur(radius: 5)
            shape.fill(fill)
            GlassRim(radius: radius)
        }
    }
}

private struct GlassRim: View {
    var radius: CGFloat
    private let rim = LinearGradient(stops: [Gradient.Stop(color: Color.white, location: 0), Gradient.Stop(color: Color.white.opacity(0.6), location: 0.6), Gradient.Stop(color: Color(hex: 0xF4FAFF), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
    var body: some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(rim, lineWidth: 1.6)
        RoundedRectangle(cornerRadius: radius - 2.5, style: .continuous).stroke(Color.white.opacity(0.45), lineWidth: 0.8).padding(2.8)
    }
}

/// The capsule behind the account name (Account-Selector.svg).
struct AccountGlass: View {
    private let fill = LinearGradient(stops: [Gradient.Stop(color: Color(hex: 0xF8FBFF).opacity(0.94), location: 0), Gradient.Stop(color: Color(hex: 0xEDF3FC).opacity(0.82), location: 0.35), Gradient.Stop(color: Color(hex: 0xE5EDF9).opacity(0.86), location: 0.75), Gradient.Stop(color: Color(hex: 0xF5F9FF).opacity(0.94), location: 1)], startPoint: .top, endPoint: .bottom)

    var body: some View {
        ZStack {
            Capsule().fill(Color(hex: 0x627C9F).opacity(0.2)).offset(y: 2.5).blur(radius: 2.5)
            Capsule().fill(fill)
            Capsule().fill(LinearGradient(colors: [.white.opacity(0.55), .white.opacity(0)], startPoint: .top, endPoint: .center)).padding(1.5)
            Capsule().strokeBorder(Color.white.opacity(0.95), lineWidth: 1.6)
        }
    }
}

/// Behind the Jet Bridge card (Jet-Bridge-Card-NoText.svg).
private struct BridgeGlass: View {
    private static let colors: [Color] = [Color(hex: 0xEDF4FC).opacity(0.93), Color(hex: 0xDEE9F6).opacity(0.94), Color(hex: 0xCDDFF0).opacity(0.96)]
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        ZStack {
            shape.fill(Color(hex: 0x315E94).opacity(0.22)).offset(y: 5).blur(radius: 6)
            shape.fill(LinearGradient(colors: Self.colors, startPoint: .topLeading, endPoint: .bottomTrailing))
        }
    }
}

/// Jet Bridge, with Request, Config and Emergency contact in a row below it, each only for those who may open it.
struct HomeButtons: View {
    var pbb: (() -> Void)?
    var request: (() -> Void)?
    var config: (() -> Void)?
    var emergency: (() -> Void)?

    var body: some View {
        VStack(spacing: 12) {
            if let pbb { jetBridge(pbb) }
            if request != nil || config != nil || emergency != nil {
                HStack(spacing: 10) {
                    if let request { small("Request", "GlassRequest", action: request) }
                    if let config { small("Config", "GlassConfig", action: config) }
                    if let emergency { small("Emergency contact", "GlassPhone", action: emergency) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private func jetBridge(_ action: @escaping () -> Void) -> some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        return Button(action: action) {
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    AppIcon(name: "JetBridge", size: 26, assetHeight: 28)
                    Text("Jet Bridge").font(.title2.weight(.medium)).lineLimit(1).minimumScaleFactor(0.7)
                    Image("GlassArrow").resizable().scaledToFit().frame(width: 36, height: 36)
                }
                .foregroundColor(.navy).padding(.leading, 24)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity).frame(height: 146)
            .background(alignment: .bottomTrailing) { Image("JetBridgePhoto").resizable().scaledToFit().frame(height: 122) }
            .clipShape(shape)
            .overlay { GlassRim(radius: 22) }
            .background { BridgeGlass() }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel("Jet Bridge")
    }

    private func small(_ name: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(icon).resizable().scaledToFit().frame(width: 32, height: 32)
                Text(name).font(.subheadline.weight(.medium)).foregroundColor(.navy).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.75)
                    .frame(minHeight: 36)
            }
            .padding(.horizontal, 6).padding(.top, 14).padding(.bottom, 8)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(FrostedGlass()).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
