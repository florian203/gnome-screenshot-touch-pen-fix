# GNOME Screenshot Pen Fix

Draw one screenshot rectangle with your stylus, even when GNOME briefly loses track of the pen. If contact returns within **80 milliseconds**, the extension keeps the corner where you first put the pen down. You can keep dragging without starting over.

**Tested on a Microsoft Surface Pro 8 with a Surface Slim Pen 2, CachyOS Linux, GNOME Shell 51.2 and Wayland**, using the [linux-surface kernel](https://github.com/linux-surface/linux-surface) and [IPTSD](https://github.com/linux-surface/iptsd) 3.1.1.

## When this helps

Open GNOME’s screenshot tool, choose **Selection** and drag diagonally with the pen. If the rectangle keeps restarting under the tip and only the last small rectangle remains, try the same drag with a finger or mouse. On the test device, both worked reliably. Fast pen movements were more likely to break the selection, and rotating the flat pen in the hand changed how often it happened.

During three continuous drags on that device, the input system reported 113 brief interruptions lasting 14–75 ms. GNOME treated the returning pen as a new contact. In a follow-up test with the fix enabled, the selection stayed intact in both pen orientations. The extension reconnected 11 interruptions in one orientation.

The fix applies to **new area selections in GNOME’s screenshot tool**. It leaves handwriting, drawing apps, screen recording and system-wide pen settings alone. No changes to the kernel, IPTSD or palm rejection are required.

## Install

Use GNOME Shell 51 with user extensions enabled. Download or clone this repository and open a terminal in the folder containing this README. Choose **one** method and run the commands as your regular user, without `sudo`.

### Option 1 — Python installer

Requires Python 3 and PyGObject (`python-gobject` on CachyOS). The installer copies the extension to your personal GNOME extensions directory and enables it for your account.

```sh
python3 install.py install
```

Save your work, log out of GNOME and log back in. Keep this copy of the repository for removal. The installer stops if it finds modified files or unexpected directory contents.

### Option 2 — GNOME command line

If you prefer the built-in extension tools, use `gnome-extensions` to package and install the extension.

```sh
gnome-extensions pack gnome-screenshot-pen-fix@florian203
gnome-extensions install gnome-screenshot-pen-fix@florian203.shell-extension.zip
```

Log out of GNOME, log back in, then enable the extension.

```sh
gnome-extensions enable gnome-screenshot-pen-fix@florian203
```

## Check the result

1. Press **Print Screen** or open the screenshot tool from Quick Settings. Select **Selection** in screenshot mode.
2. Put the tip **outside the existing rectangle** and quickly drag across the screen. The first corner should stay in place until you lift the pen.
3. Wait a moment, then start another rectangle outside the first. The new selection should start at the new point.
4. Repeat with a finger or mouse. You should still be able to move the rectangle from inside and resize it from a corner.

To compare behavior, toggle **GNOME Screenshot Pen Fix** in the Extensions app. If you have an earlier local build under another name, enable only one copy at a time.

## Remove

For the Python installation, run this from the same project folder.

```sh
python3 install.py uninstall
```

For the manual installation, run these commands.

```sh
gnome-extensions disable gnome-screenshot-pen-fix@florian203
gnome-extensions uninstall gnome-screenshot-pen-fix@florian203
```

Log out and back in to finish removal.

## How it works and where it stops

The [extension](gnome-screenshot-pen-fix@florian203/extension.js) listens for drag events in GNOME’s screenshot dialog. It remembers the starting corner of a new pen selection. If the same pen device starts another drag within the time window, the extension restores that corner and lets GNOME update the opposite corner. Switching modes or closing the dialog clears the saved selection state.

- Two intentional pen contacts within 80 ms can be joined. Pause briefly before starting another selection.
- Longer interruptions can still split a selection. The underlying pen signal stays unchanged.
- The extension depends on GNOME Shell’s internal screenshot controls. Other GNOME versions, distributions, styluses and tablets are unverified. It may help on other devices if GNOME identifies the input as a pen and the contact gaps are short.
- The extension does not read screenshot pixels, save input logs or send data over the network.

If you report an issue, include your GNOME Shell version, distribution, session type, tablet and pen models, and whether the same drag works with a mouse or finger. A description of the behavior is enough. Please leave out private screenshots and raw input traces.



## Disclaimer

Most of this extension was generated with the help of AI. I have reviewed the code and tested it on my Microsoft Surface Pro 8 running CachyOS and GNOME 51.2. I cannot guarantee that it will work on other systems or remain compatible with future updates.

This software is provided without warranty. Use it at your own risk. To the extent permitted by law, I am not liable for any damage or data loss arising from its use.
