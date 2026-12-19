/**
 * SignalRGB Device Controller Plugin: Redragon Ucal K673RGB-M (75% Hall Effect, UltraMag 8K)
 * Author: thursc
 *
 * Hardware tested & verified: Brazilian ABNT2 edition (82 physical keys).
 * Note: US ANSI (81-key) layout is implemented via parameter toggle without physical hardware confirmation.
 * Architecture: Lighting runs on vendor HID Interface 2 (MI_02), leaving keyboard and
 * 8000Hz Hall Effect reporting on Interface 0 (MI_00) untouched.
 */

export function Name() { return "Redragon Ucal K673"; }
export function VendorId() { return 0x2e3c; }
export function ProductId() { return [0xc365]; }
export function Publisher() { return "thursc"; }
export function Size() { return [16, 6]; }
export function DefaultPosition() { return [0, 0]; }
export function DefaultScale() { return 1.0; }
export function DeviceType() { return "keyboard"; }
export function ConflictingProcesses() { return ["Redragon K673RGB-M PT.exe"]; }

// Interface 2 (MI_02) is the dedicated vendor-defined lighting endpoint (Usage Page 0xFF1B, Usage 0x0091)
// Key switches and 8000Hz analog Hall Effect reporting remain strictly on Interface 0 (MI_00)
export function Validate(endpoint) {
    return endpoint.interface === 2 && endpoint.usage === 0x0091 && endpoint.usage_page === 0xff1b;
}

export function ImageUrl() {
    return "https://raw.githubusercontent.com/thursc/signalrgb-redragon-ucal-k673/main/Redragon_Ucal_K673.png";
}

/* global
shutdownMode:readonly
shutdownColor:readonly
LightingMode:readonly
forcedColor:readonly
forcedLayout:readonly
winKeyLock:readonly
*/
export function ControllableParameters() {
    return [
        {
            property: "shutdownMode",
            group: "lighting",
            label: "Shutdown Mode",
            description: "Behavior when SignalRGB closes: restore onboard keyboard lighting or hold Shutdown Color.",
            type: "combobox",
            values: ["Restore Hardware Lighting", "Shutdown Color"],
            default: "Restore Hardware Lighting"
        },
        {
            property: "shutdownColor",
            group: "lighting",
            label: "Shutdown Color",
            description: "Color applied to the device when Shutdown Mode is set to Shutdown Color.",
            type: "color",
            default: "#000000"
        },
        {
            property: "LightingMode",
            group: "lighting",
            label: "Lighting Mode",
            description: "Determines RGB color source: Canvas pulls from screen effect; Forced overrides to a static color.",
            type: "combobox",
            values: ["Canvas", "Forced"],
            default: "Canvas"
        },
        {
            property: "forcedColor",
            group: "lighting",
            label: "Forced Color",
            description: "Static color applied when Forced Lighting Mode is active.",
            type: "color",
            default: "#ff0000"
        },
        {
            property: "forcedLayout",
            group: "lighting",
            label: "Keyboard Layout",
            description: "Select layout: ABNT2 (Brazil, 82 keys - Verified) or ANSI (US, 81 keys - Unverified).",
            type: "combobox",
            values: ["ABNT2 (Brazil - 82 keys)", "ANSI (US - 81 keys)"],
            default: "ABNT2 (Brazil - 82 keys)"
        },
        {
            property: "winKeyLock",
            group: "lighting",
            label: "Win Key Lock",
            description: "Highlights the Left Win key in red when Windows Key lock is active.",
            type: "boolean",
            default: false
        }
    ];
}

export function Initialize() {
    K673.Initialize();
}

export function Render() {
    K673.sendColors();
}

export function Shutdown(SystemSuspending) {
    if (SystemSuspending) {
        K673.sendColors("#000000");
        return;
    }

    const mode = (typeof shutdownMode !== "undefined") ? shutdownMode : "Restore Hardware Lighting";
    if (mode === "Shutdown Color") {
        const color = (typeof shutdownColor !== "undefined") ? shutdownColor : "#000000";
        K673.sendColors(color);
        return;
    }

    K673.sendColors("#000000");
    K673.setLightingState(false);
}

export function onforcedLayoutChanged() {
    K673.updateLayout();
}

const MATRIX_LED_COUNT = 126;
const RGB_DATA_PER_PACKET = 54; // 18 LEDs per HID packet (18 * 3 bytes = 54 bytes)
const PACKET_HEADER_SIZE = 6;
const HID_PACKET_SIZE = 64;
const TOTAL_PACKETS = (MATRIX_LED_COUNT * 3) / RGB_DATA_PER_PACKET; // 7 packets
const WIN_KEY_LOCK_LED = 111;
const WIN_KEY_LOCK_COLOR = [0xe3, 0x00, 0x0e];

export class RedragonK673Protocol {
    constructor() {
        this.endpointReady = false;
        this.Config = {
            LedNames: [],
            LedPositions: [],
            Leds: []
        };

        // Pre-allocate sparse matrix buffer (126 * 3 = 378 bytes) and 7 fixed 64-byte HID packets
        this.rgbBuffer = new Array(MATRIX_LED_COUNT * 3).fill(0);
        this.packetBuffers = [];
        for (let p = 0; p < TOTAL_PACKETS; p++) {
            const packet = new Array(HID_PACKET_SIZE).fill(0);
            packet[0] = 0x01;
            packet[1] = 0x09;
            packet[2] = 0x00;
            packet[3] = (p >> 8) & 0xFF;
            packet[4] = p & 0xFF;
            packet[5] = RGB_DATA_PER_PACKET;
            this.packetBuffers.push(packet);
        }
    }

    Initialize() {
        const deviceHID = device.getDeviceInfo();
        device.log(`Redragon Ucal K673 detected on USB bus. Product: ${deviceHID.product}`);
        device.setName("Redragon Ucal K673");
        this.detectDeviceEndpoint();
        this.updateLayout();
        this.setupCustomMode();
    }

    updateLayout() {
        const layoutName = (typeof forcedLayout !== "undefined" && forcedLayout) ? forcedLayout : "ABNT2";
        const isABNT = layoutName.indexOf("ABNT2") !== -1;
        const layoutConfig = isABNT ? K673LayoutLibrary.ABNT2 : K673LayoutLibrary.ANSI;

        this.Config.LedNames = [...layoutConfig.vLedNames];
        this.Config.LedPositions = [...layoutConfig.vLedPositions];
        this.Config.Leds = [...layoutConfig.vLeds];
        this.rgbBuffer.fill(0);

        device.setSize([16, 6]);
        device.setControllableLeds(this.Config.LedNames, this.Config.LedPositions);
    }

    setupCustomMode() {
        if (!this.endpointReady) {
            return;
        }

        // Initialize main key matrix
        device.write([0x01, 0x07, 0x01], 64);
        device.pause(5);

        // Enter direct software RGB streaming mode
        device.write([0x01, 0x09, 0x20], 64);
        device.pause(5);

        // Start frame streaming
        this.setLightingState(true);
    }

    setLightingState(start) {
        if (!this.endpointReady) {
            return;
        }

        // 0x80 = start frame streaming; 0x81 = exit streaming & restore onboard hardware profile
        device.write([0x01, 0x09, start ? 0x80 : 0x81], 64);
        device.pause(5);
    }

    sendColors(overrideColor) {
        if (!this.endpointReady) {
            return;
        }

        const rgbData = this.grabColors(overrideColor);

        for (let p = 0; p < this.packetBuffers.length; p++) {
            const packet = this.packetBuffers[p];
            const baseOffset = p * RGB_DATA_PER_PACKET;
            for (let i = 0; i < RGB_DATA_PER_PACKET; i++) {
                packet[PACKET_HEADER_SIZE + i] = rgbData[baseOffset + i];
            }
            device.write(packet, HID_PACKET_SIZE);
            device.pause(1); // Micro-pause to prevent hardware FIFO overrun
        }
    }

    grabColors(overrideColor) {
        const positions = this.Config.LedPositions;
        const leds = this.Config.Leds;
        const rgbData = this.rgbBuffer;
        const hasOverride = overrideColor !== undefined && overrideColor !== null;
        const overrideRgb = hasOverride ? hexToRgb(overrideColor) : null;
        const winLockActive = !hasOverride && typeof winKeyLock !== "undefined" && Boolean(winKeyLock);
        const isForced = !hasOverride && typeof LightingMode !== "undefined" && LightingMode === "Forced";
        const forcedRgb = isForced ? hexToRgb(typeof forcedColor !== "undefined" ? forcedColor : "#000000") : null;

        for (let i = 0; i < leds.length; i++) {
            const ledIdx = leds[i];
            let color;

            if (hasOverride) {
                color = overrideRgb;
            } else if (winLockActive && ledIdx === WIN_KEY_LOCK_LED) {
                color = WIN_KEY_LOCK_COLOR;
            } else if (isForced) {
                color = forcedRgb;
            } else {
                color = device.color(positions[i][0], positions[i][1]);
            }

            const offset = ledIdx * 3;
            rgbData[offset]     = color[0];
            rgbData[offset + 1] = color[1];
            rgbData[offset + 2] = color[2];
        }

        return rgbData;
    }

    detectDeviceEndpoint() {
        const endpoints = device.getHidEndpoints();
        for (let i = 0; i < endpoints.length; i++) {
            const ep = endpoints[i];
            if (ep.interface === 2 && ep.usage === 0x0091 && ep.usage_page === 0xff1b) {
                device.set_endpoint(ep.interface, ep.usage, ep.usage_page, ep.collection);
                this.endpointReady = true;
                device.log("Lighting endpoint locked: Interface 2, Usage 0x0091");
                return;
            }
        }
        this.endpointReady = false;
        device.log("Warning: Vendor lighting endpoint Interface 2 (MI_02, Usage Page 0xFF1B, Usage 0x0091) not found.");
    }
}

export const K673LayoutLibrary = {
    ABNT2: {
        vLedNames: [
            // Row 0 (13 keys)
            "Esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
            // Row 1 (15 keys)
            "' \"", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-_", "=+", "Backspace", "Insert",
            // Row 2 (14 keys - [11, 2] is acute/grave accent key)
            "Tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "´ `", "[{", "Delete",
            // Row 3 (15 keys - includes Ç, ~^, and ]})
            "CapsLock", "A", "S", "D", "F", "G", "H", "J", "K", "L", "Ç", "~^", "]}", "Enter", "Page Up",
            // Row 4 (15 keys - includes ISO \\| and dedicated /?)
            "Left Shift", "\\|", "Z", "X", "C", "V", "B", "N", "M", ",<", ".>", ";:", "/?", "Up Arrow", "Page Down",
            // Row 5 (10 keys)
            "Left Ctrl", "Left Win", "Left Alt", "Space", "AltGr", "Fn", "Right Ctrl", "Left Arrow", "Down Arrow", "Right Arrow"
        ],
        vLeds: [
            // Row 0 (13 keys)
            0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14,
            // Row 1 (15 keys)
            22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 36, 37,
            // Row 2 (14 keys)
            44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 59,
            // Row 3 (15 keys)
            66, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81,
            // Row 4 (15 keys)
            88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 102, 103,
            // Row 5 (10 keys)
            110, 111, 112, 116, 120, 121, 122, 123, 124, 125
        ],
        vLedPositions: [
            // Row 0
            [0, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [10, 0], [11, 0], [12, 0], [13, 0],
            // Row 1
            [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [15, 1],
            // Row 2
            [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2], [15, 2],
            // Row 3
            [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3], [15, 3],
            // Row 4
            [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4], [12, 4], [14, 4], [15, 4],
            // Row 5
            [0, 5], [1, 5], [2, 5], [5, 5], [9, 5], [10, 5], [11, 5], [13, 5], [14, 5], [15, 5]
        ]
    },
    ANSI: {
        vLedNames: [
            // Row 0 (13 keys)
            "Esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
            // Row 1 (15 keys)
            "`~", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-_", "=+", "Backspace", "Delete",
            // Row 2 (15 keys)
            "Tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[{", "]}", "\\|", "Page Up",
            // Row 3 (14 keys)
            "CapsLock", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";:", "'\"", "Enter", "Page Down",
            // Row 4 (14 keys)
            "Left Shift", "Z", "X", "C", "V", "B", "N", "M", ",<", ".>", "/?", "Right Shift", "Up Arrow", "End",
            // Row 5 (10 keys)
            "Left Ctrl", "Left Win", "Left Alt", "Space", "Right Alt", "Fn", "Right Ctrl", "Left Arrow", "Down Arrow", "Right Arrow"
        ],
        vLeds: [
            // Row 0 (13 keys)
            0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14,
            // Row 1 (15 keys)
            22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 36, 37,
            // Row 2 (15 keys)
            44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 58, 59,
            // Row 3 (14 keys)
            66, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 80, 81,
            // Row 4 (14 keys)
            88, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 102, 103, 104,
            // Row 5 (10 keys)
            110, 111, 112, 116, 120, 121, 122, 123, 124, 125
        ],
        vLedPositions: [
            // Row 0
            [0, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [10, 0], [11, 0], [12, 0], [13, 0],
            // Row 1
            [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1], [13, 1], [15, 1],
            // Row 2
            [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2], [13, 2], [15, 2],
            // Row 3
            [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [13, 3], [15, 3],
            // Row 4
            [0, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4], [13, 4], [14, 4], [15, 4],
            // Row 5
            [0, 5], [1, 5], [2, 5], [5, 5], [9, 5], [10, 5], [11, 5], [13, 5], [14, 5], [15, 5]
        ]
    }
};

function hexToRgb(hex) {
    if (typeof hex !== "string") {
        return [0, 0, 0];
    }

    const value = hex.trim();
    const longMatch = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(value);
    if (longMatch) {
        return [
            parseInt(longMatch[1], 16),
            parseInt(longMatch[2], 16),
            parseInt(longMatch[3], 16)
        ];
    }

    const shortMatch = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(value);
    if (shortMatch) {
        return [
            parseInt(shortMatch[1] + shortMatch[1], 16),
            parseInt(shortMatch[2] + shortMatch[2], 16),
            parseInt(shortMatch[3] + shortMatch[3], 16)
        ];
    }

    return [0, 0, 0];
}

const K673 = new RedragonK673Protocol();
