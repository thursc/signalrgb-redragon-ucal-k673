const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

console.log("=== STARTING K673 SIGNALRGB PLUGIN TEST SUITE ===");

const DEFAULT_ENDPOINTS = [
    { interface: 0, usage: 0x0006, usage_page: 0x0001, collection: 0x0000 },
    { interface: 1, usage: 0x0002, usage_page: 0x0001, collection: 0x0000 },
    { interface: 2, usage: 0x0091, usage_page: 0xFF1B, collection: 0x0000 }
];

// Mock SignalRGB Environment
global.device = {
    _written: [],
    _paused: 0,
    _pauseCalls: [],
    _logs: [],
    _notifications: [],
    _endpoints: DEFAULT_ENDPOINTS,
    _selectedEndpoint: null,
    _colorCalls: 0,
    _name: null,
    _size: null,
    _controllableLeds: null,
    productId: () => 0xC365,
    vendorId: () => 0x2E3C,
    getDeviceInfo: () => ({ product: "K673RGB-M", vendorId: 0x2E3C, productId: 0xC365 }),
    getHidEndpoints: () => global.device._endpoints,
    set_endpoint: (i, u, up, c) => {
        global.device._selectedEndpoint = { interface: i, usage: u, usage_page: up, collection: c };
    },
    write: (data, len) => { global.device._written.push({ data: [...data], len }); },
    pause: (ms) => {
        global.device._paused += ms;
        global.device._pauseCalls.push(ms);
    },
    color: (x, y) => {
        global.device._colorCalls += 1;
        return [255, 0, 100];
    },
    log: (msg) => { global.device._logs.push(msg); },
    setName: (name) => { global.device._name = name; },
    setSize: (s) => { global.device._size = s; },
    setControllableLeds: (n, p) => { global.device._controllableLeds = { names: n, positions: p }; },
    setImageFromUrl: (url) => {},
    notify: (t, m, lvl) => { global.device._notifications.push({ title: t, message: m, level: lvl }); }
};

function resetDeviceSpies() {
    global.device._written = [];
    global.device._paused = 0;
    global.device._pauseCalls = [];
    global.device._logs = [];
    global.device._notifications = [];
    global.device._endpoints = DEFAULT_ENDPOINTS;
    global.device._selectedEndpoint = null;
    global.device._colorCalls = 0;
}

function getLedRgbFromPackets(packets, ledIdx) {
    const packetIdx = Math.floor(ledIdx / 18);
    const byteOffset = 6 + (ledIdx % 18) * 3;
    return packets[packetIdx].data.slice(byteOffset, byteOffset + 3);
}

function extractAllRgbBytes(packets) {
    const rgbBytes = [];
    for (let p = 0; p < packets.length; p++) {
        rgbBytes.push(...packets[p].data.slice(6, 60));
    }
    return rgbBytes;
}

function colorForPosition(x, y) {
    return [17 + x * 13, 31 + y * 37, 5 + x * 11 + y * 17];
}

function buildExpectedCanvasBytes(layout) {
    const expected = new Array(126 * 3).fill(0);
    for (let i = 0; i < layout.vLeds.length; i++) {
        const ledIdx = layout.vLeds[i];
        const [x, y] = layout.vLedPositions[i];
        const [r, g, b] = colorForPosition(x, y);
        expected[ledIdx * 3] = r;
        expected[ledIdx * 3 + 1] = g;
        expected[ledIdx * 3 + 2] = b;
    }
    return expected;
}

function assertValidRgbFrame(packets) {
    assert.strictEqual(packets.length, 7, "Frame must emit exactly 7 HID packets");
    for (let p = 0; p < 7; p++) {
        const entry = packets[p];
        assert.strictEqual(entry.len, 64, `Packet ${p}: write length must be 64`);
        assert.strictEqual(entry.data.length, 64, `Packet ${p}: buffer length must be 64 bytes`);
        assert.deepStrictEqual(
            entry.data.slice(0, 6),
            [0x01, 0x09, 0x00, 0x00, p, 54],
            `Packet ${p}: header must be [0x01, 0x09, 0x00, 0x00, ${p}, 54]`
        );
        assert.deepStrictEqual(
            entry.data.slice(60, 64),
            [0, 0, 0, 0],
            `Packet ${p}: trailing 4 padding bytes must be zeroed`
        );
    }
}

global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
global.LightingMode = "Canvas";
global.forcedColor = "#ff0000";
global.shutdownMode = "Restore Hardware Lighting";
global.shutdownColor = "#000000";
global.winKeyLock = false;

async function runTests() {
    const pluginPath = path.resolve(__dirname, '../Redragon_Ucal_K673_Controller.js');
    assert.ok(fs.existsSync(pluginPath), `Plugin file must exist at: ${pluginPath}`);

    let passedGroups = 0;

    // Import plugin as native ES Module
    const exportsObj = await import(pathToFileURL(pluginPath).href);

    // 1. Metadata, Exports, and USB Identifiers Tests
    console.log("-> Testing metadata, exports, and USB identifiers...");
    assert.strictEqual(exportsObj.VendorId(), 0x2E3C, "Vendor ID must be 0x2E3C");
    assert.deepStrictEqual(exportsObj.ProductId(), [0xC365], "ProductId MUST be an array of numbers [0xC365]");
    assert.strictEqual(exportsObj.Publisher(), "thursc", "Publisher must be thursc");
    assert.strictEqual(exportsObj.Name(), "Redragon Ucal K673", "Name must be Redragon Ucal K673");
    assert.strictEqual(exportsObj.DeviceType(), "keyboard", "DeviceType must be keyboard");
    assert.deepStrictEqual(exportsObj.Size(), [16, 6], "Canvas grid size must be [16, 6]");
    assert.deepStrictEqual(exportsObj.DefaultPosition(), [0, 0], "DefaultPosition must be [0, 0]");
    assert.strictEqual(exportsObj.DefaultScale(), 1.0, "DefaultScale must be 1.0");
    assert.deepStrictEqual(
        exportsObj.ConflictingProcesses(),
        ["Redragon K673RGB-M PT.exe"],
        "ConflictingProcesses must list Redragon K673RGB-M PT.exe"
    );
    assert.strictEqual(
        "Documentation" in exportsObj,
        false,
        "Documentation export must be removed"
    );
    assert.strictEqual(
        exportsObj.ImageUrl(),
        "https://raw.githubusercontent.com/thursc/signalrgb-redragon-ucal-k673/main/Redragon_Ucal_K673.png",
        "ImageUrl must return raw GitHub PNG URL"
    );
    assert.strictEqual(
        exportsObj.ImageUrl().startsWith("data:"),
        false,
        "ImageUrl must not embed base64 data URI"
    );

    // Strict Endpoint Validation
    assert.strictEqual(exportsObj.Validate({ interface: 2, usage: 0x0091, usage_page: 0xFF1B }), true, "Validate must accept Interface 2");
    assert.strictEqual(exportsObj.Validate({ interface: 0, usage: 0x0006, usage_page: 0x0001 }), false, "Validate must reject Interface 0 (key switches / Hall sensors)");
    assert.strictEqual(exportsObj.Validate({ interface: 1, usage: 0x0002, usage_page: 0x0001 }), false, "Validate must reject Interface 1 (mouse/consumer)");
    passedGroups++;

    // 2. ControllableParameters Tests
    console.log("-> Testing ControllableParameters schema...");
    const params = exportsObj.ControllableParameters();
    assert.strictEqual(params.length, 6, "ControllableParameters must expose exactly 6 parameters");
    const expectedParams = [
        {
            property: "shutdownMode",
            group: "lighting",
            type: "combobox",
            values: ["Restore Hardware Lighting", "Shutdown Color"],
            default: "Restore Hardware Lighting"
        },
        {
            property: "shutdownColor",
            group: "lighting",
            type: "color",
            default: "#000000"
        },
        {
            property: "LightingMode",
            group: "lighting",
            type: "combobox",
            values: ["Canvas", "Forced"],
            default: "Canvas"
        },
        {
            property: "forcedColor",
            group: "lighting",
            type: "color",
            default: "#ff0000"
        },
        {
            property: "forcedLayout",
            group: "lighting",
            type: "combobox",
            values: ["ABNT2 (Brazil - 82 keys)", "ANSI (US - 81 keys)"],
            default: "ABNT2 (Brazil - 82 keys)"
        },
        {
            property: "winKeyLock",
            group: "lighting",
            type: "boolean",
            default: false
        }
    ];
    assert.deepStrictEqual(
        params.map(p => p.property),
        expectedParams.map(p => p.property),
        "ControllableParameters must expose the exact expected property names"
    );
    const paramByProp = Object.fromEntries(params.map(p => [p.property, p]));
    for (const expected of expectedParams) {
        const actual = paramByProp[expected.property];
        assert.ok(actual, `${expected.property} parameter must exist`);
        assert.strictEqual(actual.property, expected.property, `${expected.property}: property mismatch`);
        assert.strictEqual(actual.group, expected.group, `${expected.property}: group must be ${expected.group}`);
        assert.strictEqual(actual.type, expected.type, `${expected.property}: type must be ${expected.type}`);
        assert.strictEqual(actual.default, expected.default, `${expected.property}: default mismatch`);
        if (expected.type === "combobox") {
            assert.deepStrictEqual(actual.values, expected.values, `${expected.property}: combobox values mismatch`);
        }
    }
    passedGroups++;

    // 3. Brazilian ABNT2 Matrix Tests (PRIMARY PHYSICAL TARGET)
    console.log("-> Testing physical matrix for ABNT2 layout (82 physical keys)...");
    const abnt = exportsObj.K673LayoutLibrary.ABNT2;
    assert.strictEqual(abnt.vLeds.length, 82, "ABNT2 layout must have exactly 82 physical keys");
    assert.strictEqual(abnt.vLedNames.length, 82, "vLedNames must contain 82 entries");
    assert.strictEqual(abnt.vLedPositions.length, 82, "vLedPositions must contain 82 coordinates");

    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("Ç")], 77, "LED for 'Ç' must be 77");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("/?")], 100, "LED for '/?' ABNT2 must be 100");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("\\|")], 89, "LED for '\\|' ISO must be 89");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("~^")], 78, "LED for '~^' must be 78");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("]}")], 79, "LED for ']}' must be 79");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("´ `")], 55, "LED for '´ `' must be 55");
    assert.strictEqual(abnt.vLeds[abnt.vLedNames.indexOf("Left Win")], 111, "LED for 'Left Win' must be 111");
    assert.strictEqual(new Set(abnt.vLeds).size, abnt.vLeds.length, "ABNT2 matrix must not have duplicate LED indices");
    passedGroups++;

    // 4. ANSI Layout Test (Unverified Fallback)
    console.log("-> Testing matrix for ANSI layout (81 keys)...");
    const ansi = exportsObj.K673LayoutLibrary.ANSI;
    assert.strictEqual(ansi.vLeds.length, 81, "ANSI layout must have exactly 81 keys");
    assert.strictEqual(ansi.vLedNames.length, 81, "ANSI vLedNames must have exactly 81 names");
    assert.strictEqual(ansi.vLedPositions.length, 81, "ANSI vLedPositions must have exactly 81 coordinates");
    assert.strictEqual(new Set(ansi.vLeds).size, ansi.vLeds.length, "ANSI matrix must not have duplicate LED indices");
    passedGroups++;

    // 5. Protocol Config Hygiene & Pre-allocated Buffers
    console.log("-> Testing protocol config hygiene and pre-allocated buffers...");
    const proto = new exportsObj.RedragonK673Protocol();
    assert.strictEqual(proto.endpointReady, false, "endpointReady must initialize to false");
    assert.strictEqual("DeviceProductID" in proto.Config, false, "Dead property DeviceProductID must be removed");
    assert.strictEqual("DeviceName" in proto.Config, false, "Dead property DeviceName must be removed");
    assert.strictEqual("DeviceEndpoint" in proto.Config, false, "Dead property DeviceEndpoint must be removed");
    assert.strictEqual(proto.rgbBuffer.length, 126 * 3, "rgbBuffer must be pre-allocated to 378 bytes");
    assert.strictEqual(proto.packetBuffers.length, 7, "packetBuffers must pre-allocate 7 packets");
    const initialRgbRef = proto.rgbBuffer;
    const initialPacketRefs = [...proto.packetBuffers];
    resetDeviceSpies();
    proto.detectDeviceEndpoint();
    assert.strictEqual(proto.endpointReady, true, "endpointReady must become true after detecting Interface 2");
    proto.updateLayout();
    proto.sendColors();
    assertValidRgbFrame(global.device._written);
    assert.strictEqual(proto.rgbBuffer, initialRgbRef, "rgbBuffer must be reused in-place across frames");
    for (let p = 0; p < 7; p++) {
        assert.strictEqual(proto.packetBuffers[p], initialPacketRefs[p], `packetBuffers[${p}] must be reused in-place`);
    }
    passedGroups++;

    // 6. Initialize Lifecycle, Endpoint Detection, and No device.notify
    console.log("-> Testing Initialize lifecycle, endpoint detection, and no device.notify...");
    resetDeviceSpies();
    global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
    exportsObj.Initialize();
    assert.strictEqual(global.device._notifications.length, 0, "Initialize must NOT call device.notify");
    assert.ok(global.device._logs.length >= 2, "Initialize must log detection and endpoint lock");
    assert.deepStrictEqual(
        global.device._selectedEndpoint,
        { interface: 2, usage: 0x0091, usage_page: 0xFF1B, collection: 0x0000 },
        "Initialize must lock Interface 2 lighting endpoint"
    );
    assert.strictEqual(global.device._written.length, 3, "Initialize must send exactly 3 setup commands");
    assert.deepStrictEqual(global.device._written[0].data.slice(0, 3), [0x01, 0x07, 0x01], "Cmd 1: Enable main key matrix");
    assert.deepStrictEqual(global.device._written[1].data.slice(0, 3), [0x01, 0x09, 0x20], "Cmd 2: Enter direct software mode");
    assert.deepStrictEqual(global.device._written[2].data.slice(0, 3), [0x01, 0x09, 0x80], "Cmd 3: Start frame streaming");
    assert.deepStrictEqual(global.device._pauseCalls, [5, 5, 5], "Setup commands must keep 5ms pauses");
    passedGroups++;

    // 7. Missing Interface 2 (MI_02) Guard — Zero Blind HID Writes
    console.log("-> Testing missing Interface 2 (MI_02) guard prevents blind HID writes...");
    const originalGetHidEndpoints = global.device.getHidEndpoints;
    try {
        resetDeviceSpies();
        global.device.getHidEndpoints = () => [
            { interface: 0, usage: 0x0006, usage_page: 0x0001, collection: 0x0000 },
            { interface: 1, usage: 0x0002, usage_page: 0x0001, collection: 0x0000 }
        ];
        global.shutdownMode = "Restore Hardware Lighting";
        exportsObj.Initialize();
        assert.strictEqual(global.device._selectedEndpoint, null, "Must not call set_endpoint when MI_02 is missing");
        assert.ok(
            global.device._logs.some(msg => /warning/i.test(msg) && /interface 2|MI_02/i.test(msg)),
            "Missing Interface 2 must log a warning via device.log"
        );
        assert.strictEqual(global.device._written.length, 0, "Initialize() must issue 0 device.write() calls when MI_02 is missing");
        assert.strictEqual(global.device._pauseCalls.length, 0, "Initialize() must issue 0 device.pause() calls when MI_02 is missing");

        exportsObj.Render();
        assert.strictEqual(global.device._written.length, 0, "Render() must issue 0 device.write() calls when MI_02 is missing");
        assert.strictEqual(global.device._pauseCalls.length, 0, "Render() must issue 0 device.pause() calls when MI_02 is missing");

        exportsObj.Shutdown(false);
        assert.strictEqual(global.device._written.length, 0, "Shutdown(false) must issue 0 device.write() calls when MI_02 is missing");
        assert.strictEqual(global.device._pauseCalls.length, 0, "Shutdown(false) must issue 0 device.pause() calls when MI_02 is missing");
    } finally {
        global.device.getHidEndpoints = originalGetHidEndpoints;
        resetDeviceSpies();
        exportsObj.Initialize();
        assert.strictEqual(global.device._written.length, 3, "Restored Interface 2 must re-enable Initialize() HID setup");
        resetDeviceSpies();
    }
    passedGroups++;

    // 8. Canvas Render (ABNT2 & ANSI Full 378-Byte Verification), Packet Structure, and Pauses
    console.log("-> Testing Canvas Render full 378-byte mapping (ABNT2 & ANSI), headers, padding, and pauses...");
    const originalColorFn = global.device.color;
    try {
        global.device.color = (x, y) => {
            global.device._colorCalls += 1;
            return colorForPosition(x, y);
        };
        global.LightingMode = "Canvas";
        global.winKeyLock = false;

        // ABNT2 Canvas full 378-byte verification
        global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
        exportsObj.onforcedLayoutChanged();
        resetDeviceSpies();
        exportsObj.Render();
        assertValidRgbFrame(global.device._written);
        assert.deepStrictEqual(global.device._pauseCalls, [1, 1, 1, 1, 1, 1, 1], "ABNT2 Render must pause 1ms per packet");
        assert.strictEqual(global.device._colorCalls, 82, "ABNT2 Canvas mode must query device.color once per LED");
        const actualAbntBytes = extractAllRgbBytes(global.device._written);
        const expectedAbntBytes = buildExpectedCanvasBytes(abnt);
        assert.strictEqual(actualAbntBytes.length, 378, "ABNT2 frame must carry exactly 378 RGB bytes across 7 packets");
        assert.deepStrictEqual(
            actualAbntBytes,
            expectedAbntBytes,
            "All 378 ABNT2 RGB bytes must match mapped (x, y) colors and 0 for every unmapped LED slot"
        );

        // ANSI Canvas full 378-byte verification
        global.forcedLayout = "ANSI (US - 81 keys)";
        exportsObj.onforcedLayoutChanged();
        resetDeviceSpies();
        exportsObj.Render();
        assertValidRgbFrame(global.device._written);
        assert.deepStrictEqual(global.device._pauseCalls, [1, 1, 1, 1, 1, 1, 1], "ANSI Render must pause 1ms per packet");
        assert.strictEqual(global.device._colorCalls, 81, "ANSI Canvas mode must query device.color once per LED");
        const actualAnsiBytes = extractAllRgbBytes(global.device._written);
        const expectedAnsiBytes = buildExpectedCanvasBytes(ansi);
        assert.strictEqual(actualAnsiBytes.length, 378, "ANSI frame must carry exactly 378 RGB bytes across 7 packets");
        assert.deepStrictEqual(
            actualAnsiBytes,
            expectedAnsiBytes,
            "All 378 ANSI RGB bytes must match mapped (x, y) colors and 0 for every unmapped LED slot"
        );
    } finally {
        global.device.color = originalColorFn;
        global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
        exportsObj.onforcedLayoutChanged();
        resetDeviceSpies();
    }
    passedGroups++;

    // 9. Forced Mode & 3-digit / 6-digit / Invalid Hex Parsing
    console.log("-> Testing Forced mode and 3-digit / 6-digit / invalid hex parsing...");
    const hexCases = [
        { input: "#1a2B3c", expected: [0x1a, 0x2b, 0x3c] },
        { input: "4d5e6f", expected: [0x4d, 0x5e, 0x6f] },
        { input: "#f0a", expected: [0xff, 0x00, 0xaa] },
        { input: "08F", expected: [0x00, 0x88, 0xff] },
        { input: "invalid", expected: [0, 0, 0] },
        { input: "#12345", expected: [0, 0, 0] },
        { input: "", expected: [0, 0, 0] }
    ];
    global.LightingMode = "Forced";
    global.winKeyLock = false;
    for (const tc of hexCases) {
        global.forcedColor = tc.input;
        resetDeviceSpies();
        exportsObj.Render();
        assertValidRgbFrame(global.device._written);
        assert.strictEqual(global.device._colorCalls, 0, `Forced mode (${tc.input}) must not query device.color`);
        assert.deepStrictEqual(
            getLedRgbFromPackets(global.device._written, 0),
            tc.expected,
            `Forced hex "${tc.input}" must parse to [${tc.expected.join(", ")}]`
        );
        assert.deepStrictEqual(
            getLedRgbFromPackets(global.device._written, 77),
            tc.expected,
            `Forced hex "${tc.input}" must apply across all active LEDs`
        );
    }
    passedGroups++;

    // 10. Win Key Lock Behavior (On/Off in Canvas & Forced, Overridden by Shutdown)
    console.log("-> Testing winKeyLock on/off and shutdown override...");
    global.LightingMode = "Canvas";
    global.winKeyLock = true;
    resetDeviceSpies();
    exportsObj.Render();
    assertValidRgbFrame(global.device._written);
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 111), [0xe3, 0x00, 0x0e], "winKeyLock=true must highlight Left Win LED 111 in red");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 0), [255, 0, 100], "Other keys must keep canvas color when winKeyLock=true");

    global.LightingMode = "Forced";
    global.forcedColor = "#102030";
    resetDeviceSpies();
    exportsObj.Render();
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 111), [0xe3, 0x00, 0x0e], "winKeyLock=true must still highlight LED 111 in Forced mode");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 0), [0x10, 0x20, 0x30], "Other keys must use forcedColor");
    passedGroups++;

    // 11. Layout Switch Clears Stale Exclusive LEDs
    console.log("-> Testing layout switching clears stale exclusive LEDs...");
    global.LightingMode = "Forced";
    global.forcedColor = "#aabbcc";
    global.winKeyLock = false;
    global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
    exportsObj.onforcedLayoutChanged();
    resetDeviceSpies();
    exportsObj.Render();
    // ABNT2-only LEDs: 79 (]}), 89 (\|), 100 (/?). ANSI-only LEDs: 58 (\|), 104 (End).
    for (const led of [79, 89, 100]) {
        assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, led), [0xaa, 0xbb, 0xcc], `ABNT2 LED ${led} must be lit`);
    }
    for (const led of [58, 104]) {
        assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, led), [0, 0, 0], `ANSI-only LED ${led} must be dark on ABNT2`);
    }

    global.forcedLayout = "ANSI (US - 81 keys)";
    exportsObj.onforcedLayoutChanged();
    resetDeviceSpies();
    exportsObj.Render();
    for (const led of [79, 89, 100]) {
        assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, led), [0, 0, 0], `Stale ABNT2 LED ${led} must be cleared after switching to ANSI`);
    }
    for (const led of [58, 104]) {
        assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, led), [0xaa, 0xbb, 0xcc], `ANSI LED ${led} must be lit`);
    }

    global.forcedLayout = "ABNT2 (Brazil - 82 keys)";
    exportsObj.onforcedLayoutChanged();
    resetDeviceSpies();
    exportsObj.Render();
    for (const led of [58, 104]) {
        assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, led), [0, 0, 0], `Stale ANSI LED ${led} must be cleared after switching back to ABNT2`);
    }
    passedGroups++;

    // 12. Shutdown(true) — System Suspend Stays Dark Without 0x81
    console.log("-> Testing Shutdown(true) system suspend behavior...");
    global.winKeyLock = true;
    global.shutdownMode = "Restore Hardware Lighting";
    global.shutdownColor = "#ff8800";
    resetDeviceSpies();
    exportsObj.Shutdown(true);
    assertValidRgbFrame(global.device._written);
    assert.strictEqual(
        global.device._written.some(w => w.data[0] === 0x01 && w.data[1] === 0x09 && w.data[2] === 0x81),
        false,
        "Shutdown(true) must NOT send 0x81 hardware lighting restoration"
    );
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 0), [0, 0, 0], "Shutdown(true) must turn off active LEDs");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 111), [0, 0, 0], "Shutdown(true) must override winKeyLock and turn off LED 111");
    passedGroups++;

    // 13. Shutdown(false) — Restore Hardware Lighting
    console.log("-> Testing Shutdown(false) in Restore Hardware Lighting mode...");
    global.winKeyLock = true;
    global.shutdownMode = "Restore Hardware Lighting";
    global.shutdownColor = "#ff8800";
    resetDeviceSpies();
    exportsObj.Shutdown(false);
    assert.strictEqual(global.device._written.length, 8, "Restore Hardware Lighting shutdown must send 7 RGB packets + 1 state command");
    assertValidRgbFrame(global.device._written.slice(0, 7));
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written.slice(0, 7), 0), [0, 0, 0], "Restore mode must flush black to LEDs");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written.slice(0, 7), 111), [0, 0, 0], "Restore mode must override winKeyLock and flush black");
    assert.deepStrictEqual(global.device._written[7].data.slice(0, 3), [0x01, 0x09, 0x81], "Restore mode must end with [0x01, 0x09, 0x81]");

    // Undefined shutdownMode fallback defaults to Restore Hardware Lighting
    global.shutdownMode = undefined;
    resetDeviceSpies();
    exportsObj.Shutdown(false);
    assert.strictEqual(global.device._written.length, 8, "Undefined shutdownMode must default to Restore Hardware Lighting");
    assert.deepStrictEqual(global.device._written[7].data.slice(0, 3), [0x01, 0x09, 0x81], "Default shutdownMode must end with [0x01, 0x09, 0x81]");
    passedGroups++;

    // 14. Shutdown(false) — Shutdown Color Mode (6-digit and 3-digit hex, no 0x81)
    console.log("-> Testing Shutdown(false) in Shutdown Color mode...");
    global.winKeyLock = true;
    global.shutdownMode = "Shutdown Color";
    global.shutdownColor = "#12ab34";
    resetDeviceSpies();
    exportsObj.Shutdown(false);
    assertValidRgbFrame(global.device._written);
    assert.strictEqual(
        global.device._written.some(w => w.data[0] === 0x01 && w.data[1] === 0x09 && w.data[2] === 0x81),
        false,
        "Shutdown Color mode must NOT send 0x81"
    );
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 0), [0x12, 0xab, 0x34], "Shutdown Color must send exact 6-digit RGB");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 111), [0x12, 0xab, 0x34], "Shutdown Color must override winKeyLock");
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 1), [0, 0, 0], "Unmapped LEDs must stay dark in Shutdown Color mode");

    global.shutdownColor = "#3c9";
    resetDeviceSpies();
    exportsObj.Shutdown(false);
    assertValidRgbFrame(global.device._written);
    assert.deepStrictEqual(getLedRgbFromPackets(global.device._written, 0), [0x33, 0xcc, 0x99], "Shutdown Color must support 3-digit hex");
    passedGroups++;

    console.log("\n========================================================");
    console.log(`PASS: ALL ${passedGroups} TEST GROUPS PASSED WITH 100% SUCCESS!`);
    console.log("========================================================");
}

runTests().catch(err => {
    console.error("TEST FAILED:", err);
    process.exit(1);
});
