import SwiftUI

/// Flights of single days: cancelled, added or flown with another aircraft (the website's pbb-day-flights.js).
/// `data` is any reply with accountFlights, offFlights, extraFlights, dayAircraft, aircraftTypes and canMarkFlights.
struct DayFlights {
    struct Flight: Identifiable, Hashable {
        var type: String
        var number: String
        var time: String
        var extra = false
        var by = ""
        var id: String { type + "|" + number }
    }
    var data: JSON
    /// Changes of the open day that are not saved yet.
    var edits = DayEdits()

    /// Monday is 1, as in the saved schedule.
    static func weekday(_ date: String) -> Int {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let parts = date.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, let day = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return 1 }
        return (calendar.component(.weekday, from: day) + 5) % 7 + 1
    }

    private func matches(_ row: JSON, _ flight: Flight) -> Bool { row.type.text == flight.type && row.flightNo.text == flight.number }

    /// Weekly flights of that weekday plus the ones added for the date, in time order.
    func flights(_ date: String, _ type: String) -> [Flight] {
        let weekday = Self.weekday(date)
        var rows: [Flight] = []
        for item in data.accountFlights.list where item.type.text == type {
            let runs: Bool = item.days.list.contains { (day: JSON) -> Bool in day.int == weekday }
            if runs { rows.append(Flight(type: type, number: item.flightNo.text, time: item.time.text)) }
        }
        for item in data.extraFlights.list where item.type.text == type && item.date.text == date {
            let flight = Flight(type: type, number: item.flightNo.text, time: item.time.text, extra: true, by: item.by.text)
            if !edits.removed.contains(flight.id) { rows.append(flight) }
        }
        for flight in edits.added where flight.type == type { rows.append(flight) }
        return rows.sorted { (a: Flight, b: Flight) -> Bool in
            let first: String = a.time.isEmpty ? "99:99" : a.time
            let second: String = b.time.isEmpty ? "99:99" : b.time
            return first == second ? a.number < b.number : first < second
        }
    }
    func savedOff(_ date: String, _ flight: Flight) -> JSON? { data.offFlights.list.first { $0.date.text == date && matches($0, flight) } }
    func off(_ date: String, _ flight: Flight) -> JSON? {
        guard let reason = edits.off[flight.id] else { return savedOff(date, flight) }
        return reason.isEmpty ? nil : JSON(["reason": reason])
    }
    func savedAircraft(_ date: String, _ flight: Flight) -> JSON? { data.dayAircraft.list.first { $0.date.text == date && matches($0, flight) } }
    func aircraftChange(_ date: String, _ flight: Flight) -> JSON? {
        guard let name = edits.aircraft[flight.id] else { return savedAircraft(date, flight) }
        return name == usualAircraft(flight) ? nil : JSON(["aircraftType": name])
    }
    /// What was signed for this flight; nil when nothing was, or when the reply holds no checklists.
    func state(_ date: String, _ flight: Flight) -> String? {
        var driver = false, spotter = false
        for record in data.records.list {
            guard record.date.text == date, record.flightNo.text == flight.number, !record.outsideDuty.bool else { continue }
            let way: String = JSON.first(record.movement, record.type, JSON("arrival"))
            guard way == flight.type else { continue }
            if record.completedAt.exists { return "Completed" }
            if record.spotterSubmittedAt.exists { spotter = true }
            if record.driverSubmittedAt.exists || record.signedAt.driver.exists { driver = true }
        }
        if spotter { return "Spotter only" }
        return driver ? "Driver only" : nil
    }
    func regular(_ type: String, _ number: String) -> JSON? { data.accountFlights.list.first { $0.type.text == type && $0.flightNo.text == number } }
    func usualAircraft(_ flight: Flight) -> String { regular(flight.type, flight.number)?.aircraftType.text ?? "" }

    /// The type most flights of this direction use: the default for a new flight number.
    func commonAircraft(_ type: String) -> String {
        var count: [String: Int] = [:]
        for item in data.accountFlights.list where item.type.text == type {
            let name: String = item.aircraftType.text
            if !name.isEmpty { count[name, default: 0] += 1 }
        }
        return count.max { $0.value < $1.value }?.key ?? ""
    }
    /// The account's own types first.
    func aircraftNames(_ current: String) -> [String] {
        var names: [String] = [current]
        for item in data.accountFlights.list { names.append(item.aircraftType.text) }
        for item in data.aircraftTypes.list { names.append(item.text) }
        var seen: Set<String> = [""]
        return names.filter { seen.insert($0).inserted }
    }

    /// What differs from the weekly schedule, short enough for a calendar day.
    func summary(_ date: String) -> (arrivals: Int, departures: Int, change: String) {
        var arrivals = 0, departures = 0, cancelled = 0, added = 0
        var aircraft = false
        for way in FlightWay.allCases {
            for flight in flights(date, way.rawValue) {
                if off(date, flight) != nil { cancelled += 1; continue }
                if way == .arrival { arrivals += 1 } else { departures += 1 }
                if flight.extra { added += 1 } else if aircraftChange(date, flight) != nil { aircraft = true }
            }
        }
        var marks: [String] = []
        if cancelled > 0 { marks.append("−\(cancelled)") }
        if added > 0 { marks.append("+\(added)") }
        if aircraft { marks.append("A/C") }
        return (arrivals, departures, marks.joined(separator: " "))
    }
}

/// What a person changed on the open day; sent to the server with Save changes.
struct DayEdits: Equatable {
    /// The reason a flight does not operate; empty when it operates after all.
    var off: [String: String] = [:]
    var aircraft: [String: String] = [:]
    var removed: Set<String> = []
    var added: [DayFlights.Flight] = []
}

/// One day a person tapped.
struct PickedDay: Identifiable { var date: String; var id: String { date } }

/// The two directions, in the colours and with the planes LAKE chose.
enum FlightWay: String, CaseIterable {
    case arrival, departure
    var icon: String { self == .arrival ? "FlightArrival" : "FlightDeparture" }
    var plural: String { self == .arrival ? "Arrivals" : "Departures" }
    var ink: Color { self == .arrival ? Color(hex: 0x0E5C2A) : Color(hex: 0x0B45A8) }
    var tint: Color { self == .arrival ? Color(hex: 0xDCF3DE) : Color(hex: 0xD6E6FC) }
    func counted(_ count: Int) -> String { "\(count) " + (count == 1 ? String(plural.dropLast()) : plural) }

    @ViewBuilder func plane(_ height: CGFloat) -> some View {
        Image(icon).resizable().scaledToFit().frame(height: height).accessibilityHidden(true)
    }
}

/// "3 Arrivals" and "3 Departures" side by side.
struct DayCounts: View {
    var arrivals: Int
    var departures: Int
    var body: some View {
        HStack(spacing: 10) { chip(.arrival, arrivals); chip(.departure, departures) }
    }

    private func chip(_ way: FlightWay, _ count: Int) -> some View {
        HStack(spacing: 8) {
            way.plane(18)
            Text(way.counted(count)).font(.subheadline.weight(.semibold)).foregroundColor(way.ink).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, minHeight: 42)
        .background(way.tint, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}

func dayTitle(_ date: String) -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.dateFormat = "yyyy-MM-dd"
    guard let day = format.date(from: date) else { return date }
    format.dateFormat = "EEEE, MMM d"
    return format.string(from: day)
}

/// A month of days with arrivals and departures, as counts or as flight numbers, and what was changed.
struct DayFlightsCalendar: View {
    var data: JSON
    /// yyyy-MM
    var month: String
    var selected: String
    var numbers: Bool
    var pick: (String) -> Void

    var body: some View {
        let flights = DayFlights(data: data), blanks = (DayFlights.weekday(month + "-01") + 2) % 7
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4, alignment: .top), count: 7), spacing: 4) {
            // The operating week starts on Friday, as in the reports.
            ForEach(["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"], id: \.self) { Text($0).font(.caption.weight(.semibold)).foregroundColor(.muted).padding(.bottom, 2) }
            ForEach(0..<blanks, id: \.self) { index in tile(Color.clear, chosen: false).id("blank\(index)") }
            ForEach(1...ReportMonth.days(month), id: \.self) { day in cell(flights, day) }
        }
    }

    private func tile<Content: View>(_ content: Content, chosen: Bool) -> some View {
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        return content
            .frame(maxWidth: .infinity, minHeight: 62, alignment: .top)
            .background(chosen ? Color(hex: 0xDCE9FC) : Color.white.opacity(0.55), in: shape)
            .overlay(shape.stroke(chosen ? Color(hex: 0x1D4ED8) : Color(hex: 0xC5D6EC), lineWidth: chosen ? 1.8 : 0.8))
    }

    private func cell(_ flights: DayFlights, _ day: Int) -> some View {
        let date = month + "-" + String(format: "%02d", day), summary = flights.summary(date)
        var spoken: String = "Day \(day), \(summary.arrivals) arrivals, \(summary.departures) departures"
        if !summary.change.isEmpty { spoken += ", changed" }
        let content = VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 2) {
                Text(String(day)).font(.system(size: 14, weight: .bold)).foregroundColor(.navy)
                Spacer(minLength: 0)
                Text(summary.change).font(.system(size: 9, weight: .bold)).foregroundColor(.amber).lineLimit(1).minimumScaleFactor(0.6)
            }
            if numbers {
                list(flights, date, .arrival)
                list(flights, date, .departure)
            } else {
                pill(.arrival, summary.arrivals)
                pill(.departure, summary.departures)
            }
        }
        .padding(4)
        return Button { pick(date) } label: { tile(content, chosen: date == selected).contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .accessibilityLabel(spoken)
    }

    private func pill(_ way: FlightWay, _ count: Int) -> some View {
        HStack(spacing: 3) {
            way.plane(11)
            Text("\(count)").font(.system(size: 12, weight: .bold).monospacedDigit()).foregroundColor(way.ink)
        }
        .frame(maxWidth: .infinity, minHeight: 17)
        .background(way.tint, in: RoundedRectangle(cornerRadius: 5, style: .continuous))
    }

    private func list(_ flights: DayFlights, _ date: String, _ way: FlightWay) -> some View {
        ForEach(flights.flights(date, way.rawValue)) { flight in
            Text((flight.extra ? "+" : "") + flight.number)
                .font(.system(size: 10, weight: .semibold))
                .strikethrough(flights.off(date, flight) != nil)
                .foregroundColor(way.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// Cancels, adds or changes the flights of one date. Nothing is sent before Save changes.
struct DayFlightsView: View {
    @Environment(\.dismiss) private var dismiss
    var station: String
    var account: String
    var date: String
    @State var data: JSON
    /// Loads the parent page again and returns its new reply.
    var reload: () async -> JSON?
    @State private var edits = DayEdits()
    @State private var asking: DayFlights.Flight?
    @State private var typing: DayFlights.Flight?
    @State private var typed = ""
    @State private var adding = false
    @State private var askDiscard = false
    @State private var busy = false
    @State private var problem = ""

    private var editable: Bool { data.canMarkFlights.bool }
    private var changed: Bool { edits != DayEdits() }
    private var flights: DayFlights { DayFlights(data: data, edits: edits) }

    private var askingShown: Binding<Bool> { Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }) }
    private var typingShown: Binding<Bool> { Binding(get: { typing != nil }, set: { if !$0 { typing = nil } }) }
    private var question: String { "Why did " + (asking?.number ?? "this flight") + " not operate?" }

    var body: some View {
        page
        .confirmationDialog("Discard unsaved flight changes?", isPresented: $askDiscard, titleVisibility: .visible) { Button("Discard", role: .destructive) { dismiss() } }
        .confirmationDialog(question, isPresented: askingShown, titleVisibility: .visible, presenting: asking) { flight in reasons(flight) }
        .alert("Aircraft type", isPresented: typingShown, presenting: typing) { flight in otherAircraft(flight) }
        .sheet(isPresented: $adding) { NavigationStack { AddDayFlightForm(flights: flights, date: date, title: dayTitle(date), add: add) } }
    }

    @ViewBuilder private func reasons(_ flight: DayFlights.Flight) -> some View {
        Button("No flight") { mark(flight, "none") }
        Button("Cancelled") { mark(flight, "cancelled") }
        Button("Direct move") { mark(flight, "direct") }
        Button("Delay") { mark(flight, "delay") }
    }

    @ViewBuilder private func otherAircraft(_ flight: DayFlights.Flight) -> some View {
        TextField("B777-300ER", text: $typed).textInputAutocapitalization(.characters).autocorrectionDisabled()
        Button("OK") { aircraft(flight, typed.trimmingCharacters(in: .whitespaces).uppercased()) }
        Button("Cancel", role: .cancel) {}
    }

    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                heading
                Notice(text: problem, error: true)
                section(.arrival)
                section(.departure)
                if editable {
                    Button { adding = true } label: { Label("Add flight", systemImage: "plus").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                }
            }
            .padding(16)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { if editable { saveBar } }
        .background(PageBackground())
        .disabled(busy)
        .overlay { if busy { ProgressView() } }
        .toolbar(.hidden, for: .navigationBar)
        .presentationDragIndicator(.visible)
        .interactiveDismissDisabled(changed)
    }

    private var heading: some View {
        let summary = flights.summary(date)
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "calendar").font(.title3.weight(.semibold)).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(dayTitle(date)).font(.title3.bold())
                    Text("\(station) / \(account)" + (editable ? " · Changes apply to this day only" : "")).font(.footnote).foregroundColor(.muted)
                }
                Spacer(minLength: 0)
                Button { if changed { askDiscard = true } else { dismiss() } } label: { Image(systemName: "xmark").font(.subheadline.bold()).frame(width: 44, height: 44) }.accessibilityLabel("Close")
            }
            .foregroundColor(.navy)
            DayCounts(arrivals: summary.arrivals, departures: summary.departures)
        }
        .padding(.top, 8)
    }

    private var saveBar: some View {
        Button { Task { await save() } } label: { Label("Save changes", systemImage: "checkmark") }
            .buttonStyle(FilledButton())
            .disabled(!changed || busy)
            .padding(.horizontal, 16).padding(.vertical, 10)
    }

    private func section(_ way: FlightWay) -> some View {
        let rows = flights.flights(date, way.rawValue)
        let operating = rows.filter { flights.off(date, $0) == nil }.count
        return VStack(spacing: 0) {
            HStack(spacing: 8) {
                way.plane(20)
                Text("\(way.plural) (\(operating))").font(.headline).foregroundColor(way.ink)
                Spacer()
            }
            .padding(.horizontal, 14).frame(minHeight: 44).background(way.tint)
            if rows.isEmpty { Text("No flights on this day.").font(.subheadline).foregroundColor(.muted).frame(maxWidth: .infinity, alignment: .leading).padding(14) }
            ForEach(rows) { flight in
                if flight.id != rows.first?.id { Divider().padding(.horizontal, 14) }
                row(flight)
            }
        }
        .background(Color.white.opacity(0.85))
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color(hex: 0xC5D6EC), lineWidth: 0.8))
    }

    private func row(_ flight: DayFlights.Flight) -> some View {
        let off = flights.off(date, flight), change = flights.aircraftChange(date, flight)
        let current = change?.aircraftType.text ?? flights.usualAircraft(flight)
        let detail = [flight.time, current].filter { !$0.isEmpty }.joined(separator: " · ")
        return VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(flight.number).font(.headline).foregroundColor(.navy).strikethrough(off != nil)
                    Text(detail).font(.caption.monospacedDigit()).foregroundColor(.muted)
                }
                .lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 0)
                if editable { buttons(flight, off: off != nil, current: current) }
            }
            notes(flight, off: off, change: change)
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
    }

    @ViewBuilder private func buttons(_ flight: DayFlights.Flight, off: Bool, current: String) -> some View {
        if off {
            Button { mark(flight, "") } label: { small("Operating", "checkmark.circle") }.buttonStyle(.plain)
        } else {
            Menu {
                ForEach(flights.aircraftNames(current), id: \.self) { name in
                    Button { aircraft(flight, name) } label: { if name == current { Label(name, systemImage: "checkmark") } else { Text(name) } }
                }
                Button("Other…") { typed = ""; typing = flight }
            } label: { small("Change A/C", "airplane") }
            .accessibilityLabel("Change aircraft of \(flight.number)")
            if flight.extra { Button { remove(flight) } label: { small("Remove", "trash") }.buttonStyle(.plain) }
            else { Button { asking = flight } label: { small("Not operating", "nosign") }.buttonStyle(.plain) }
        }
    }

    private func small(_ text: String, _ icon: String) -> some View {
        let shape = RoundedRectangle(cornerRadius: 9, style: .continuous)
        return HStack(spacing: 4) { Image(systemName: icon); Text(text) }
            .font(.caption.weight(.semibold)).foregroundColor(.navy)
            .lineLimit(1).fixedSize()
            .padding(.horizontal, 8).frame(minHeight: 36)
            .background(Color.white, in: shape)
            .overlay(shape.stroke(Color(hex: 0xB9CDE6), lineWidth: 1))
            .contentShape(Rectangle())
    }

    @ViewBuilder private func notes(_ flight: DayFlights.Flight, off: JSON?, change: JSON?) -> some View {
        if let off { note(Self.reasonName(off.reason.text) + " · not counted", off.by.text) }
        else {
            if let state = flights.state(date, flight) { Text(state).font(.footnote).foregroundColor(.muted) }
            if let change, !flight.extra {
                let usual = flights.usualAircraft(flight)
                let was: String = usual.isEmpty ? "" : " · usually " + usual
                note("Aircraft changed for this day" + was, change.by.text)
            }
        }
        if flight.extra { note("Added for this day", flight.by) }
        if unsaved(flight) {
            Text("Not saved").font(.footnote.weight(.semibold)).foregroundColor(.bad)
        }
    }

    private static func reasonName(_ reason: String) -> String {
        switch reason {
        case "cancelled": return "Cancelled"
        case "direct": return "Direct move"
        case "delay": return "Delay"
        default: return "No flight"
        }
    }

    private func unsaved(_ flight: DayFlights.Flight) -> Bool {
        if edits.off[flight.id] != nil || edits.aircraft[flight.id] != nil { return true }
        return edits.added.contains { $0.id == flight.id }
    }

    private func note(_ text: String, _ by: String) -> some View { Text(by.isEmpty ? text : text + " · " + by).font(.footnote).foregroundColor(.amber) }

    // MARK: Changes, kept here until they are saved

    private func mark(_ flight: DayFlights.Flight, _ reason: String) {
        let saved = flights.savedOff(date, flight)?.reason.text ?? ""
        edits.off[flight.id] = reason == saved ? nil : reason
    }

    private func aircraft(_ flight: DayFlights.Flight, _ name: String) {
        guard !name.isEmpty else { return }
        let fresh = edits.added.contains { $0.id == flight.id }
        let saved = flights.savedAircraft(date, flight)?.aircraftType.text ?? flights.usualAircraft(flight)
        edits.aircraft[flight.id] = name == saved && !fresh ? nil : name
    }

    private func remove(_ flight: DayFlights.Flight) {
        edits.off[flight.id] = nil
        edits.aircraft[flight.id] = nil
        if edits.added.contains(where: { $0.id == flight.id }) { edits.added.removeAll { $0.id == flight.id } } else { edits.removed.insert(flight.id) }
    }

    private func add(_ flight: DayFlights.Flight, _ name: String) {
        edits.added.append(flight)
        edits.aircraft[flight.id] = name.isEmpty ? nil : name
    }

    /// One request for each change. What was sent leaves the list, so that Save can be tapped again after a problem.
    private func save() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        do {
            for id in edits.removed.sorted() {
                try await send("flight-extra", id, ["time": "", "remove": true])
                edits.removed.remove(id)
            }
            for flight in edits.added {
                try await send("flight-extra", flight.id, ["time": flight.time, "aircraftType": edits.aircraft[flight.id] ?? "", "remove": false])
                edits.added.removeAll { $0.id == flight.id }
                edits.aircraft[flight.id] = nil
            }
            for (id, reason) in edits.off {
                let value: Any = reason.isEmpty ? NSNull() as Any : reason as Any
                try await send("flight-off", id, ["reason": value])
                edits.off[id] = nil
            }
            for (id, name) in edits.aircraft {
                try await send("flight-aircraft", id, ["aircraftType": name])
                edits.aircraft[id] = nil
            }
            _ = await reload()
            dismiss()
        } catch {
            problem = error.localizedDescription
            if let latest = await reload() { data = latest }
        }
    }

    private func send(_ path: String, _ id: String, _ more: [String: Any]) async throws {
        let parts = id.components(separatedBy: "|")
        var body = more
        body["station"] = station
        body["account"] = account
        body["date"] = date
        body["type"] = parts[0]
        body["flightNo"] = parts.dropFirst().joined(separator: "|")
        _ = try await API.shared.load("/has-pbb-api/dashboard/" + path, body: body)
    }
}

private struct AddDayFlightForm: View {
    @Environment(\.dismiss) private var dismiss
    var flights: DayFlights
    var date: String
    var title: String
    var add: (DayFlights.Flight, String) -> Void
    @State private var type = "arrival"
    @State private var number = ""
    @State private var time = ""
    @State private var aircraft = ""
    @State private var picked = false
    @State private var problem = ""

    private var clean: String { number.filter { !$0.isWhitespace }.uppercased() }
    /// "0930" is accepted for 09:30.
    private var clock: String {
        let text = time.trimmingCharacters(in: .whitespaces)
        guard text.count == 4, text.allSatisfy({ $0.isNumber }) else { return text }
        return String(text.prefix(2)) + ":" + String(text.suffix(2))
    }

    var body: some View {
        Form {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            Picker("Direction", selection: $type) { Text("Arrival").tag("arrival"); Text("Departure").tag("departure") }.pickerStyle(.segmented)
            Section {
                TextField("Flight number", text: $number).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField((type == "arrival" ? "STA" : "STD") + " HH:MM", text: $time).keyboardType(.numbersAndPunctuation)
                HStack {
                    TextField("Aircraft type", text: Binding(get: { aircraft }, set: { aircraft = $0; picked = true })).textInputAutocapitalization(.characters).autocorrectionDisabled()
                    Menu { ForEach(flights.aircraftNames(aircraft), id: \.self) { name in Button(name) { aircraft = name; picked = true } } } label: { Image(systemName: "list.bullet").frame(width: 44, height: 32) }.accessibilityLabel("Choose aircraft type")
                }
            } footer: { Text("A regular flight number fills in its usual time and aircraft.") }
        }
        .wavePage()
        .navigationTitle("Add flight · \(title)").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Add", action: check).disabled(clean.isEmpty) }
        }
        .onAppear(perform: fill)
        .onChange(of: number) { _ in fill() }
        .onChange(of: type) { _ in fill() }
    }

    private func fill() {
        let known = flights.regular(type, clean)
        if time.isEmpty, let usual = known?.time.text { time = usual }
        if !picked { aircraft = JSON.first(known?.aircraftType ?? JSON(), JSON(flights.commonAircraft(type))) }
    }

    /// The server's own rules, checked here as the flight is sent only with Save changes.
    private func check() {
        if clean.range(of: "^[A-Z0-9]{2,3}[0-9]{1,4}$", options: .regularExpression) == nil { problem = "Enter a flight number such as QF93, without a letter at the end."; return }
        if clock.range(of: "^([01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) == nil { problem = "Enter the flight time as HH:MM."; return }
        if flights.flights(date, type).contains(where: { $0.number == clean }) { problem = clean + " is already in the list for this day."; return }
        add(DayFlights.Flight(type: type, number: clean, time: clock, extra: true), aircraft.trimmingCharacters(in: .whitespaces).uppercased())
        dismiss()
    }
}

/// The month shown in Modify Flights and the day that was tapped.
@MainActor
final class DayFlightsMonth: ObservableObject {
    @Published var month = ReportStore.thisMonth
    @Published var reply: JSON?
    @Published var problem = ""
    @Published var day: PickedDay?
    /// The day with the blue outline, also shown below the calendar.
    @Published var selected = AccountStatistics.today

    func load(_ scope: Workspace) async -> JSON? {
        let wanted = month
        do {
            let latest = try await API.shared.load("/has-pbb-api/dashboard/flight-days?station=\(scope.station)&account=\(scope.account)&month=\(wanted)")
            guard wanted == month, !Task.isCancelled else { return nil }
            reply = latest
            problem = ""
            return latest
        } catch {
            if wanted == month, !Task.isCancelled { problem = error.localizedDescription }
            return nil
        }
    }
}

/// Modify Flights in Flight Configuration: one month of this account. The page around it opens the tapped day.
struct ModifyFlightsPage: View {
    var scope: Workspace
    @ObservedObject var days: DayFlightsMonth
    @State private var numbers = Self.startsWithNumbers
    #if DEBUG
    private static let startsWithNumbers = Demo.step == "modifynumbers"
    #else
    private static let startsWithNumbers = false
    #endif

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Picker("Show", selection: $numbers) {
                Text("Summary").tag(false)
                Text("Flight numbers").tag(true)
            }
            .pickerStyle(.segmented)
            monthBar
            if !days.problem.isEmpty { LoadProblem(text: days.problem) { Task { _ = await days.load(scope) } } }
            if let reply = days.reply { calendar(reply) }
            else if days.problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
        }
    }

    private var monthBar: some View {
        HStack(spacing: 6) {
            Image(systemName: "calendar").font(.headline).accessibilityHidden(true)
            Text(ReportMonth.title(days.month)).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 4)
            step("Previous month", "chevron.left", -1).disabled(days.month <= "2026-01")
            Button { days.month = ReportStore.thisMonth; days.selected = AccountStatistics.today } label: { box(Text("Today").font(.subheadline.weight(.semibold)).padding(.horizontal, 10)) }.buttonStyle(.plain)
            step("Next month", "chevron.right", 1)
        }
        .foregroundColor(.navy)
    }

    private func step(_ name: String, _ icon: String, _ by: Int) -> some View {
        Button { days.month = ReportMonth.step(days.month, by) } label: { box(Image(systemName: icon).font(.subheadline.bold()).frame(width: 36)) }
            .buttonStyle(.plain).accessibilityLabel(name)
    }

    private func box<Content: View>(_ content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        return content.frame(minHeight: 38).background(Color.white.opacity(0.7), in: shape).overlay(shape.stroke(Color(hex: 0xB9CDE6), lineWidth: 1)).contentShape(Rectangle())
    }

    @ViewBuilder private func calendar(_ reply: JSON) -> some View {
        DayFlightsCalendar(data: reply, month: days.month, selected: days.selected, numbers: numbers) { date in
            days.selected = date
            days.day = PickedDay(date: date)
        }
        HStack(spacing: 16) {
            ForEach(FlightWay.allCases, id: \.self) { way in
                HStack(spacing: 6) { way.plane(14); Text(way.plural) }
            }
            Text("−1 +1 A/C").fontWeight(.bold).foregroundColor(.amber)
            Text("Changed")
        }
        .font(.footnote).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.7)
        if days.selected.hasPrefix(days.month) { chosenDay(reply) }
        Text(reply.canMarkFlights.bool ? "Tap a day to cancel or add a flight or change its aircraft. Changes also show in QA." : "Tap a day to see its flights. You do not have permission to change them.")
            .font(.footnote).foregroundColor(.muted)
    }

    private func chosenDay(_ reply: JSON) -> some View {
        let summary = DayFlights(data: reply).summary(days.selected)
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "calendar").accessibilityHidden(true)
                Text(dayTitle(days.selected)).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 4)
                Button { days.day = PickedDay(date: days.selected) } label: {
                    HStack(spacing: 4) { Text("View flights"); Image(systemName: "chevron.right") }.font(.subheadline.weight(.semibold)).foregroundColor(.link).frame(minHeight: 32)
                }
                .buttonStyle(.plain)
            }
            .font(.headline).foregroundColor(.navy)
            DayCounts(arrivals: summary.arrivals, departures: summary.departures)
        }
        .card(12)
    }
}
