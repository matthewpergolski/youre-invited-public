import XCTest

/// One step of a walk. What a guest's finger does: {"tap": "Yes"}, {"type": "Birch\n"}, {"wait": 2},
/// {"drag": [600, 300]} (a finger down at 600 points from the top, moved to 300). What a guest must see:
/// {"seen": "Next"} (the named thing is on the screen, above the keyboard and the bars over it), and
/// {"still": "Reply"} (the named thing does not move for 4 seconds).
enum Step: Decodable {
  case tap(String), type(String), wait(Double), drag(from: Double, to: Double), seen(String), still(String)

  private enum Key: String, CodingKey { case tap, type, wait, drag, seen, still }

  init(from decoder: Decoder) throws {
    let step = try decoder.container(keyedBy: Key.self)
    if let label = try step.decodeIfPresent(String.self, forKey: .tap) {
      self = .tap(label)
    } else if let text = try step.decodeIfPresent(String.self, forKey: .type) {
      self = .type(text)
    } else if let seconds = try step.decodeIfPresent(Double.self, forKey: .wait) {
      self = .wait(seconds)
    } else if let label = try step.decodeIfPresent(String.self, forKey: .seen) {
      self = .seen(label)
    } else if let label = try step.decodeIfPresent(String.self, forKey: .still) {
      self = .still(label)
    } else {
      let ends = try step.decode([Double].self, forKey: .drag)
      self = .drag(from: ends[0], to: ends[1])
    }
  }
}

/// Taps and types in the simulator's Safari as a guest's fingers do, from a file of steps, and checks what a
/// guest must see. A browser test has no keyboard on screen; this has the phone's own. `tools/phone_walk.py`
/// runs it and records the screen.
final class Taps: XCTestCase {
  private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

  /// The thing on the page with this name. Only the page: the keyboard's own bar has a "Next" too.
  private func onThePage(_ label: String) -> XCUIElement {
    let found = safari.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    XCTAssertTrue(found.waitForExistence(timeout: 20), "Nothing on the page is named \"\(label)\".")
    return found
  }

  /// Where the page stops being seen: the top of the keyboard, or of Safari's address bar, which floats over the
  /// keyboard's own bar while a guest types.
  private var coveredFrom: CGFloat {
    let addressBar = safari.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'CapsuleNavigationBar'")).firstMatch
    let over = [safari.keyboards.firstMatch, addressBar].filter(\.exists).map(\.frame.minY)
    return over.min() ?? safari.frame.maxY
  }

  func testWalk() throws {
    let file = try XCTUnwrap(ProcessInfo.processInfo.environment["STEPS"], "Name the steps' file in TEST_RUNNER_STEPS.")
    let steps = try JSONDecoder().decode([Step].self, from: Data(contentsOf: URL(fileURLWithPath: file)))
    safari.activate()
    let corner = safari.coordinate(withNormalizedOffset: .zero)
    for step in steps {
      switch step {
      case .tap(let label):
        onThePage(label).tap()
      case .seen(let label):
        let place = onThePage(label).frame
        XCTAssertGreaterThanOrEqual(place.minY, safari.webViews.firstMatch.frame.minY, "\"\(label)\" is above the top of the page's part of the screen.")
        XCTAssertLessThanOrEqual(place.maxY, coveredFrom, "\"\(label)\" is behind the keyboard or the bars over it.")
      case .still(let label):
        let thing = onThePage(label)
        let first = thing.frame.minY
        for _ in 0..<16 {
          Thread.sleep(forTimeInterval: 0.25)
          XCTAssertEqual(thing.frame.minY, first, accuracy: 1, "\"\(label)\" moved by itself.")
        }
      case .type(let text):
        safari.typeText(text)
      case .wait(let seconds):
        Thread.sleep(forTimeInterval: seconds)
      case .drag(let from, let to):
        corner.withOffset(CGVector(dx: 200, dy: from)).press(forDuration: 0.05, thenDragTo: corner.withOffset(CGVector(dx: 200, dy: to)))
      }
    }
  }
}
