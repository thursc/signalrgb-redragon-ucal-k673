English | [Português (Brasil)](README.pt-BR.md)

# SignalRGB Plugin — Redragon Ucal K673RGB-M

<p align="center">
  <img src="Redragon_Ucal_K673.png" alt="Redragon Ucal K673RGB-M" width="480">
</p>

<p align="center">
  <a href="https://signalrgb.com"><img src="https://img.shields.io/badge/SignalRGB-Device%20Plugin-2563EB" alt="SignalRGB Device Plugin"></a>
  <a href="#hardware-compatibility"><img src="https://img.shields.io/badge/Layout-ABNT2%20Verified-16A34A" alt="Layout ABNT2 Verified"></a>
  <a href="https://github.com/thursc/signalrgb-redragon-ucal-k673/actions/workflows/test.yml"><img src="https://github.com/thursc/signalrgb-redragon-ucal-k673/actions/workflows/test.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4B5563" alt="MIT License"></a>
</p>

Standalone SignalRGB device controller plugin for the **Redragon Ucal K673RGB-M** (75% Hall Effect magnetic gaming keyboard, 8000 Hz polling rate).

## Hardware Compatibility

> **Compatibility Notice:** This plugin supports **only** the wired **Redragon Ucal K673RGB-M** (UltraMag 8K Hall Effect, USB `0x2E3C:0xC365`); wireless/mechanical variants (such as **Ucal Pro / `K673-RGB-PRO`** or **Ucal Max**) use different hardware and are not supported. Physical testing and verification were performed exclusively on the **Brazilian ABNT2** edition (82 physical keys). **US ANSI (81 keys)** is implemented via the `Keyboard Layout` setting, but has not been verified on physical ANSI hardware yet. Feedback and pull requests from ANSI owners are welcome.

Verified ABNT2-specific LED mappings:
- `Ç` — LED 77
- `` ´ ` `` — LED 55
- `~ ^` — LED 78
- `] }` — LED 79
- ISO `\ |` — LED 89
- Dedicated `/?` — LED 100

## Installation

### Option 1: Automatic Installation via SignalRGB Addons (Recommended)

1. Open SignalRGB and go to **Settings → Addons**.
2. Add the repository URL:
   ```text
   https://github.com/thursc/signalrgb-redragon-ucal-k673
   ```
   (branch: `main`).
3. Enable the addon, then restart SignalRGB or open **Devices → Reload Plugins**.
4. The keyboard appears under **Devices** as **Redragon Ucal K673**.

> **Note:** Do not keep a duplicate manual copy of `Redragon_Ucal_K673_Controller.js` inside `WhirlwindFX\Plugins\` when using Addons — manual files override Addons.

### Option 2: Manual Installation

1. Download [`Redragon_Ucal_K673_Controller.js`](https://github.com/thursc/signalrgb-redragon-ucal-k673/releases/latest/download/Redragon_Ucal_K673_Controller.js) directly (or choose a version from [Releases](https://github.com/thursc/signalrgb-redragon-ucal-k673/releases)).
2. Copy `Redragon_Ucal_K673_Controller.js` into SignalRGB's user plugins folder:
   ```text
   %USERPROFILE%\Documents\WhirlwindFX\Plugins\
   ```
   > **Note:** If Windows OneDrive redirects your `Documents` folder, the active directory may be `%USERPROFILE%\OneDrive\Documents\WhirlwindFX\Plugins\`. Create the `Plugins` directory if it does not already exist.
3. Restart SignalRGB, or open **Devices → Reload Plugins**.
4. The keyboard appears under **Devices** as **Redragon Ucal K673**.

## Configuration

The following device parameters are exposed in SignalRGB:

| Parameter | Values / Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `Keyboard Layout` | `ABNT2 (Brazil - 82 keys)`, `ANSI (US - 81 keys)` | `ABNT2 (Brazil - 82 keys)` | Selects the physical key and LED mapping (`ABNT2` verified on hardware; `ANSI` unverified). |
| `Lighting Mode` | `Canvas`, `Forced` | `Canvas` | `Canvas` streams live colors from SignalRGB; `Forced` applies a static color. |
| `Forced Color` | Color (`#rrggbb`) | `#ff0000` | Static color used when `Lighting Mode` is set to `Forced`. |
| `Shutdown Mode` | `Restore Hardware Lighting`, `Shutdown Color` | `Restore Hardware Lighting` | Behavior when SignalRGB exits: restores onboard lighting or holds `Shutdown Color`. On system sleep/suspend, LEDs turn off (`#000000`) without re-enabling onboard lighting. |
| `Shutdown Color` | Color (`#rrggbb`) | `#000000` | Static color held when SignalRGB exits in `Shutdown Color` mode. |

## Technical Specifications

| Property | Value |
| :--- | :--- |
| Vendor ID (VID) | `0x2E3C` |
| Product ID (PID) | `0xC365` |
| USB Product String | `K673RGB-M` |
| Firmware Revision | `0x0200` |
| Canvas Grid | `16 × 6` |
| Lighting Endpoint | HID Interface 2 (`MI_02`), Usage Page `0xFF1B`, Usage `0x0091` (64-byte HID reports) |
| Streaming Format | 7 packets per frame (126-LED sparse buffer = 378 bytes; 54 RGB bytes + 6-byte header per packet, zero-padded to 64 bytes) |

### Input Isolation

Lighting commands run exclusively over vendor HID Interface 2 (`MI_02`). Keyboard reporting, Hall Effect analog sensing, Rapid Trigger, and 8000 Hz polling remain untouched on Interface 0 (`MI_00`). The plugin does not write to onboard flash memory or alter actuation points and calibration settings.

## Troubleshooting & Conflicts

- **Official Redragon software conflict:** This plugin declares `Redragon K673RGB-M PT.exe` via SignalRGB's `ConflictingProcesses()`, so SignalRGB warns if the official Redragon software is running. Close `Redragon K673RGB-M PT.exe` (or any other official Redragon utility if your regional software uses a different `.exe` name) from the Windows system tray to avoid concurrent HID Interface 2 (`MI_02`) writes, flickering, or dropped frames.
- **Keyboard not detected:** Verify that the addon is enabled under **Settings → Addons** (or, for manual installations, that `Redragon_Ucal_K673_Controller.js` is placed directly inside your active `WhirlwindFX\Plugins\` folder, checking OneDrive redirection if applicable), restart SignalRGB, and check the SignalRGB device console logs for Interface 2 (`MI_02`) messages.

## Development & Testing

Requires **Node.js 20.19+ / 22.7+**. Run the local test suite (mocked SignalRGB lifecycle, packet framing, shutdown modes, and ABNT2/ANSI layout checks):

```bash
node tests/test_k673_plugin.cjs
```

## License & Disclaimer

Licensed under the [MIT License](LICENSE) — Copyright (c) 2026 thursc.

This is an independent community project and is not affiliated with, sponsored by, or endorsed by Redragon or WhirlwindFX / SignalRGB. All product names and trademarks belong to their respective owners.
