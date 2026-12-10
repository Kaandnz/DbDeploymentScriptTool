using System.Runtime.InteropServices;

namespace GecisNotlari.Platform;

/// <summary>
/// Registers a native macOS AppKit main menu (App + Edit) so standard Cocoa responder
/// shortcuts (Cmd+A, Cmd+C, Cmd+V, Cmd+X, Cmd+Z, Cmd+Shift+Z, Cmd+Q) route properly
/// into WKWebView inputs and Monaco Editor on Apple Silicon and Intel Macs.
/// </summary>
public static class MacMenuFix
{
    private const string ObjcLib = "/usr/lib/libobjc.dylib";

    [DllImport(ObjcLib, EntryPoint = "objc_getClass")]
    private static extern IntPtr ObjcGetClass(string className);

    [DllImport(ObjcLib, EntryPoint = "sel_registerName")]
    private static extern IntPtr SelRegisterName(string selectorName);

    [DllImport(ObjcLib, EntryPoint = "objc_msgSend")]
    private static extern IntPtr Send0(IntPtr receiver, IntPtr selector);

    [DllImport(ObjcLib, EntryPoint = "objc_msgSend")]
    private static extern IntPtr Send1(IntPtr receiver, IntPtr selector, IntPtr arg1);

    [DllImport(ObjcLib, EntryPoint = "objc_msgSend")]
    private static extern IntPtr Send1Ulong(IntPtr receiver, IntPtr selector, nuint arg1);

    [DllImport(ObjcLib, EntryPoint = "objc_msgSend")]
    private static extern IntPtr Send3(IntPtr receiver, IntPtr selector, IntPtr arg1, IntPtr arg2, IntPtr arg3);

    // NSEventModifierFlagCommand (1 << 20) | NSEventModifierFlagShift (1 << 17)
    private const nuint FlagCommand = 1u << 20;
    private const nuint FlagShift = 1u << 17;

    public static void InstallEditMenu()
    {
        if (!RuntimeInformation.IsOSPlatform(OSPlatform.OSX))
            return;

        try
        {
            var nsAppClass = ObjcGetClass("NSApplication");
            var nsMenuClass = ObjcGetClass("NSMenu");
            var nsMenuItemClass = ObjcGetClass("NSMenuItem");
            if (nsAppClass == IntPtr.Zero || nsMenuClass == IntPtr.Zero || nsMenuItemClass == IntPtr.Zero)
                return;

            var app = Send0(nsAppClass, SelRegisterName("sharedApplication"));
            if (app == IntPtr.Zero)
                return;

            var allocSel = SelRegisterName("alloc");
            var initSel = SelRegisterName("init");
            var initWithTitleSel = SelRegisterName("initWithTitle:");
            var addItemSel = SelRegisterName("addItem:");
            var setSubmenuSel = SelRegisterName("setSubmenu:");

            var mainMenu = Send0(Send0(nsMenuClass, allocSel), initSel);

            // 1. Application Menu (index 0 on macOS)
            var appMenuItem = Send0(Send0(nsMenuItemClass, allocSel), initSel);
            var appMenu = Send1(Send0(nsMenuClass, allocSel), initWithTitleSel, CreateNSString("Geçiş Notları"));
            AddItem(appMenu, "Geçiş Notları'ndan Çık", "terminate:", "q", FlagCommand);
            Send1(appMenuItem, setSubmenuSel, appMenu);
            Send1(mainMenu, addItemSel, appMenuItem);

            // 2. Edit Menu (enables Cmd+Z/Shift+Cmd+Z/Cmd+X/Cmd+C/Cmd+V/Cmd+A inside WKWebView)
            var editMenuItem = Send0(Send0(nsMenuItemClass, allocSel), initSel);
            var editMenu = Send1(Send0(nsMenuClass, allocSel), initWithTitleSel, CreateNSString("Düzenle"));
            AddItem(editMenu, "Geri Al", "undo:", "z", FlagCommand);
            AddItem(editMenu, "Yinele", "redo:", "z", FlagCommand | FlagShift);
            AddSeparator(editMenu);
            AddItem(editMenu, "Kes", "cut:", "x", FlagCommand);
            AddItem(editMenu, "Kopyala", "copy:", "c", FlagCommand);
            AddItem(editMenu, "Yapıştır", "paste:", "v", FlagCommand);
            AddItem(editMenu, "Tümünü Seç", "selectAll:", "a", FlagCommand);
            Send1(editMenuItem, setSubmenuSel, editMenu);
            Send1(mainMenu, addItemSel, editMenuItem);

            Send1(app, SelRegisterName("setMainMenu:"), mainMenu);
        }
        catch
        {
            // Never crash startup if AppKit menu registration is unavailable
        }
    }

    private static void AddItem(IntPtr menu, string title, string action, string keyEquivalent, nuint modifiers)
    {
        var nsMenuItemClass = ObjcGetClass("NSMenuItem");
        var item = Send3(
            Send0(nsMenuItemClass, SelRegisterName("alloc")),
            SelRegisterName("initWithTitle:action:keyEquivalent:"),
            CreateNSString(title),
            SelRegisterName(action),
            CreateNSString(keyEquivalent));

        Send1Ulong(item, SelRegisterName("setKeyEquivalentModifierMask:"), modifiers);
        Send1(menu, SelRegisterName("addItem:"), item);
    }

    private static void AddSeparator(IntPtr menu)
    {
        var nsMenuItemClass = ObjcGetClass("NSMenuItem");
        var sep = Send0(nsMenuItemClass, SelRegisterName("separatorItem"));
        Send1(menu, SelRegisterName("addItem:"), sep);
    }

    private static IntPtr CreateNSString(string value)
    {
        var nsStringClass = ObjcGetClass("NSString");
        var utf8Ptr = Marshal.StringToCoTaskMemUTF8(value);
        try
        {
            return Send1(nsStringClass, SelRegisterName("stringWithUTF8String:"), utf8Ptr);
        }
        finally
        {
            Marshal.FreeCoTaskMem(utf8Ptr);
        }
    }
}
