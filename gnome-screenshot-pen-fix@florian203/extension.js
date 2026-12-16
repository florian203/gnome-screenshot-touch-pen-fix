// GNOME Shell 51 · Keep the original corner across short gaps in pen input.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const GAP_MS = 80;

function inspect(event) {
    if (!event)
        return null;
    const type = event.type();
    const E = Clutter.EventType;
    if ([E.TOUCH_BEGIN, E.TOUCH_UPDATE, E.TOUCH_END, E.TOUCH_CANCEL].includes(type))
        return {skip: true};
    if (type !== E.BUTTON_PRESS && type !== E.MOTION && type !== E.BUTTON_RELEASE)
        return null;
    const d = event.get_source_device();
    const D = Clutter.InputDeviceType;
    const T = Clutter.InputDeviceToolType;
    const id = d?.get_device_type();
    const tool = event.get_device_tool()?.get_tool_type();
    const btn = type === E.MOTION ? 0 : event.get_button();
    const ipts = d?.get_device_name()?.startsWith('IPTSD Virtual Stylus');
    if (id === D.TOUCHSCREEN_DEVICE || id === D.ERASER_DEVICE ||
        tool === T.ERASER || (btn && btn !== Clutter.BUTTON_PRIMARY))
        return {skip: true};
    const pen = tool === T.PEN || ((tool == null || tool === T.NONE) &&
        (ipts || id === D.PEN_DEVICE || id === D.TABLET_DEVICE));
    return {pen, primary: btn === Clutter.BUTTON_PRIMARY,
        device: d ?? 'pen', time: event.get_time()};
}

function penAtStart(gesture, captured) {
    const button = gesture.get_button();
    const current = inspect(Clutter.get_current_event());
    const points = gesture.get_points() ?? [];
    const point = points.length === 1 ? inspect(gesture.get_point_event(points[0])) : null;
    const recent = captured && GLib.get_monotonic_time() - captured.wall <= GAP_MS * 1000
        ? captured.info : null;
    const candidates = [current, point, recent].filter(Boolean);
    const found = candidates.find(e => e.pen && e.primary) ?? candidates.find(e => e.pen);
    if (!found || current?.skip || point?.skip ||
        (!found.primary && (button > Clutter.BUTTON_PRIMARY || points.length > 1))) {
        return null;
    }
    return found;
}

function continues(last, pen) {
    if (!last || last.device !== pen.device)
        return false;
    const elapsed = (GLib.get_monotonic_time() - last.wall) / 1000;
    // Prefer event times when delivery is delayed. Fall back to the monotonic
    // clock if Clutter did not supply an event timestamp for this gesture.
    if (!pen.time || !last.end)
        return elapsed <= GAP_MS;
    return elapsed <= 250 && ((pen.time - last.end) >>> 0) <= GAP_MS;
}

export default class ScreenshotPenFix extends Extension {
    enable() {
        if (this._connections)
            return;
        const ui = Main.screenshotUI;
        const area = ui?._areaSelector;
        if (!area?._panGesture?.get_points || !area._panGesture.get_point_event ||
            !area._updateSelectionRect || !ui._selectionButton || !ui._castButton ||
            !Number.isFinite(area._startX) || !Number.isFinite(area._startY))
            throw new Error('This version of the GNOME screenshot selector is incompatible.');

        const connections = [];
        this._connections = connections;
        let active = null;
        let previous = null;
        let captured = null;
        const reset = () => {
            active = null;
            previous = null;
            captured = null;
        };
        const connect = (obj, signal, fn) => {
            const id = obj.connect(signal, (...args) => {
                if (this._connections !== connections)
                    return;
                try {
                    fn(...args);
                } catch (e) {
                    this.disable();
                    console.error('GNOME Screenshot Pen Fix', e);
                }
                return Clutter.EVENT_PROPAGATE;
            });
            connections.push([obj, id]);
        };

        try {
            connect(ui, 'closed', reset);
            connect(ui._selectionButton, 'notify::checked', reset);
            connect(ui._castButton, 'notify::checked', reset);
            connect(area, 'notify::mapped', reset);
            // Capture the source inside the screenshot dialog in case the pan
            // gesture has no point available when the drag starts.
            connect(ui, 'captured-event', (_, event) => {
                if (!area.mapped || !area.reactive || !ui._selectionButton.checked ||
                    ui._castButton.checked)
                    return;
                const type = event.type();
                if (type === Clutter.EventType.BUTTON_PRESS) {
                    captured = {wall: GLib.get_monotonic_time(), info: inspect(event)};
                } else if (type === Clutter.EventType.TOUCH_BEGIN ||
                           type === Clutter.EventType.BUTTON_RELEASE) {
                    captured = null;
                }
            });
            connect(area, 'drag-started', () => {
                const last = previous;
                const press = captured;
                reset();
                if (!area.mapped || !area.reactive || !ui._selectionButton.checked ||
                    ui._castButton.checked)
                    return;
                const pen = penAtStart(area._panGesture, press);
                if (!pen)
                    return;
                const cross = Clutter.CursorType.CROSSHAIR;
                // GNOME may have treated the resumed contact as a move or resize.
                // Only resume a new selection started by the same pen device.
                if (continues(last, pen)) {
                    const {x, y} = area._panGesture.get_centroid_abs();
                    area._dragCursor = cross;
                    area._startX = last.x;
                    area._startY = last.y;
                    area._lastX = Math.floor(x);
                    area._lastY = Math.floor(y);
                    area.set_cursor_type(cross);
                    area._updateSelectionRect();
                }
                if (area._dragCursor === cross)
                    active = {device: pen.device, x: area._startX, y: area._startY};
            });
            connect(area, 'drag-ended', () => {
                const anchor = active;
                reset();
                if (!anchor || !area.mapped || !area.reactive)
                    return;
                // Preserve the original point even if GNOME expanded a short
                // first contact into a small rectangle as it would for a click.
                const event = Clutter.get_current_event();
                previous = {...anchor, end: event?.get_time() ?? Clutter.get_current_event_time(),
                    wall: GLib.get_monotonic_time()};
            });
        } catch (e) {
            this.disable();
            throw e;
        }
    }

    disable() {
        const connections = this._connections ?? [];
        this._connections = null;
        for (const [obj, id] of connections)
            obj.disconnect(id);
    }
}
