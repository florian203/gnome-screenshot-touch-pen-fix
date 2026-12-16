#!/usr/bin/env python3
"""Install or remove GNOME Screenshot Pen Fix for the current GNOME user."""

import json
import os
from pathlib import Path
import sys
import tempfile

try:
    from gi.repository import Gio, GLib
except ImportError:
    sys.exit("Install PyGObject for Python 3 or follow the manual steps in README.md.")


UUID = "gnome-screenshot-pen-fix@florian203"
SOURCE = Path(__file__).resolve().parent / UUID
TARGET = Path(GLib.get_user_data_dir()) / "gnome-shell" / "extensions" / UUID
FILES = ("extension.js", "metadata.json")


def check_copy():
    """Only manage the two files from this exact version."""
    if TARGET.is_symlink() or not TARGET.is_dir():
        raise ValueError(f"Expected a regular directory at {TARGET}")
    if {p.name for p in TARGET.iterdir()} != set(FILES):
        raise ValueError(f"Unexpected directory contents. Leaving {TARGET} unchanged.")
    for name in FILES:
        path = TARGET / name
        if path.is_symlink() or not path.is_file() or path.read_bytes() != (SOURCE / name).read_bytes():
            raise ValueError(f"Stopped to preserve a different or modified file: {path}")


def configure(settings, install):
    # Apply both lists together and preserve the order of every other extension.
    settings.delay()
    changes = {}
    for key in ("enabled-extensions", "disabled-extensions"):
        before = settings.get_strv(key)
        wanted = install and key == "enabled-extensions"
        if (UUID in before) == wanted:
            continue
        after = before + [UUID] if wanted else [item for item in before if item != UUID]
        if not settings.is_writable(key) or not settings.set_strv(key, after):
            settings.revert()
            raise RuntimeError(f"GNOME cannot write {key}.")
        changes[key] = wanted
    settings.apply()
    Gio.Settings.sync()
    for key, wanted in changes.items():
        if (UUID in settings.get_strv(key)) != wanted:
            raise RuntimeError(f"GNOME did not save {key}.")


def run(install):
    if os.geteuid() == 0:
        raise ValueError("Run as your regular user without sudo.")
    metadata = json.loads((SOURCE / "metadata.json").read_text(encoding="utf-8"))
    if metadata.get("uuid") != UUID:
        raise ValueError("The extension UUID does not match the directory name.")
    schema = Gio.SettingsSchemaSource.get_default().lookup("org.gnome.shell", True)
    if not schema:
        raise RuntimeError("GNOME Shell settings are unavailable.")
    settings = Gio.Settings.new_full(schema, None, None)
    if install and (settings.get_boolean("disable-user-extensions") or
                    not settings.get_boolean("allow-extension-installation")):
        raise ValueError("User extension installation is disabled in GNOME.")

    exists = TARGET.exists() or TARGET.is_symlink()
    if exists:
        check_copy()
    elif not install:
        print("GNOME Screenshot Pen Fix is not installed for this user.")
        return

    if install:
        if not exists:
            TARGET.parent.mkdir(parents=True, exist_ok=True)
            # GNOME should only see the extension once both files are in place.
            with tempfile.TemporaryDirectory(dir=TARGET.parent) as temp:
                stage = Path(temp) / UUID
                stage.mkdir()
                for name in FILES:
                    (stage / name).write_bytes((SOURCE / name).read_bytes())
                stage.rename(TARGET)
        try:
            configure(settings, True)
        except Exception:
            if not exists:
                remove_copy()
            raise
        print("GNOME Screenshot Pen Fix installed and enabled.")
    else:
        configure(settings, False)
        remove_copy()
        print("GNOME Screenshot Pen Fix uninstalled.")
    print("Save your work, then log out of GNOME and log back in.")


def remove_copy():
    check_copy()
    for name in FILES:
        (TARGET / name).unlink()
    TARGET.rmdir()


if __name__ == "__main__":
    if sys.argv[1:] not in (["install"], ["uninstall"]):
        sys.exit("Usage: python3 install.py {install|uninstall}")
    try:
        run(sys.argv[1] == "install")
    except (OSError, ValueError, RuntimeError, GLib.Error) as error:
        sys.exit(str(error))
