function show(platform, enabled, useSettingsInsteadOfPreferences) {
    document.body.classList.add(`platform-${platform}`);

    if (!useSettingsInsteadOfPreferences) {
        // macOS 12: Safari still calls them Preferences.
        for (const el of document.querySelectorAll('.platform-mac')) {
            el.lastChild.textContent = el.lastChild.textContent.replace("Safari’s Extensions settings", "Safari’s Extensions preferences").replace("Safari Settings", "Safari Preferences");
        }
    }

    if (typeof enabled === "boolean") {
        document.body.classList.toggle(`state-on`, enabled);
        document.body.classList.toggle(`state-off`, !enabled);
    } else {
        document.body.classList.remove(`state-on`);
        document.body.classList.remove(`state-off`);
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences").addEventListener("click", openPreferences);
