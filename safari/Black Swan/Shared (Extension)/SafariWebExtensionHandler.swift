//
//  SafariWebExtensionHandler.swift
//  Shared (Extension)
//
//  Black Swan's extension talks to this through browser.runtime.sendNativeMessage.
//  It answers one message: {type: "humanCheck", reason}. With "Ask for Touch ID" on, the extension asks
//  here before anything that lowers protection, and macOS shows its own Touch ID (or password) prompt.
//  An AI agent using the computer can click buttons, but it can't pass that prompt.
//  Nothing typed or browsed is ever sent here: only the reason shown in the prompt.
//

import SafariServices
import LocalAuthentication
import os.log

class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {

    func beginRequest(with context: NSExtensionContext) {
        let request = context.inputItems.first as? NSExtensionItem
        let message: [String: Any]?
        if #available(iOS 15.0, macOS 11.0, *) {
            message = request?.userInfo?[SFExtensionMessageKey] as? [String: Any]
        } else {
            message = request?.userInfo?["message"] as? [String: Any]
        }

        guard message?["type"] as? String == "humanCheck" else {
            reply(context, ["ok": false])
            return
        }

        let reason = (message?["reason"] as? String).map { String($0.prefix(150)) } ?? "Black Swan: confirm it's you"
        let auth = LAContext()
        var error: NSError?
        // Touch ID, or the Mac's password when Touch ID isn't available.
        guard auth.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            os_log(.error, "Black Swan: can't ask for Touch ID: %@", error?.localizedDescription ?? "unknown")
            reply(context, ["ok": false])
            return
        }
        auth.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            self.reply(context, ["ok": ok])
        }
    }

    private func reply(_ context: NSExtensionContext, _ body: [String: Any]) {
        let response = NSExtensionItem()
        if #available(iOS 15.0, macOS 11.0, *) {
            response.userInfo = [SFExtensionMessageKey: body]
        } else {
            response.userInfo = ["message": body]
        }
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
