# Kora Frontend

## Hardware wallet browser support

Hardware wallet signing (WebUSB / WebHID based devices) requires a Chromium-based browser (Chrome, Edge, Brave, Opera) on desktop. Firefox and Safari do not expose the required WebUSB/WebHID APIs, and mobile browsers are not supported for hardware wallet signing.

When an unsupported browser is detected on a hardware wallet path, the app shows localized guidance (en, es, pt-BR) explaining the limitation and pointing users to a supported browser instead of failing silently.

No new environment flags are required for this behavior; detection is automatic based on browser capability checks.
