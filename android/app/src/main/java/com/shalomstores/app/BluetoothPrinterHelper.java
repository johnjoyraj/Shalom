package com.shalomstores.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Classic Bluetooth (SPP) ESC/POS Thermal Printer Helper for 58mm / 80mm printers.
 */
public class BluetoothPrinterHelper {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final String PREFS_NAME = "ShalomPrinterPrefs";
    private static final String KEY_PRINTER_NAME = "printer_name";
    private static final String KEY_PRINTER_ADDRESS = "printer_address";

    private final Context context;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public interface PrintCallback {
        void onResult(boolean success, String message);
    }

    public interface PrinterSelectedCallback {
        void onSelected(String name, String address);
    }

    public BluetoothPrinterHelper(Context context) {
        this.context = context.getApplicationContext();
    }

    public BluetoothAdapter getAdapter() {
        BluetoothManager bm = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
        if (bm != null) {
            return bm.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    public boolean isBluetoothSupported() {
        return getAdapter() != null;
    }

    public boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public void savePrinter(String name, String address) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putString(KEY_PRINTER_NAME, name != null ? name : "Thermal Printer")
                .putString(KEY_PRINTER_ADDRESS, address != null ? address : "")
                .apply();
    }

    public String getSavedPrinterAddress() {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_PRINTER_ADDRESS, "");
    }

    public String getSavedPrinterName() {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_PRINTER_NAME, "");
    }

    public String getSavedPrinterJson() {
        try {
            JSONObject obj = new JSONObject();
            obj.put("name", getSavedPrinterName());
            obj.put("address", getSavedPrinterAddress());
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @SuppressLint("MissingPermission")
    public List<BluetoothDevice> getPairedDevices() {
        List<BluetoothDevice> list = new ArrayList<>();
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null || !hasBluetoothConnectPermission()) {
            return list;
        }
        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        if (bonded != null) {
            list.addAll(bonded);
        }
        return list;
    }

    @SuppressLint("MissingPermission")
    public String getPairedPrintersJson() {
        JSONArray arr = new JSONArray();
        for (BluetoothDevice dev : getPairedDevices()) {
            try {
                JSONObject obj = new JSONObject();
                obj.put("name", dev.getName() != null ? dev.getName() : "Unknown Device");
                obj.put("address", dev.getAddress());
                arr.put(obj);
            } catch (Exception ignored) {}
        }
        return arr.toString();
    }

    @SuppressLint("MissingPermission")
    public void showPrinterPickerDialog(Activity activity, PrinterSelectedCallback callback) {
        activity.runOnUiThread(() -> {
            BluetoothAdapter adapter = getAdapter();
            if (adapter == null) {
                new AlertDialog.Builder(activity)
                        .setTitle("Bluetooth Unavailable")
                        .setMessage("This device does not support Bluetooth printing.")
                        .setPositiveButton("OK", null)
                        .show();
                return;
            }
            if (!adapter.isEnabled()) {
                new AlertDialog.Builder(activity)
                        .setTitle("Bluetooth is Off")
                        .setMessage("Please turn on Bluetooth in Android Settings and pair your 58mm thermal printer first.")
                        .setPositiveButton("OK", null)
                        .show();
                return;
            }

            List<BluetoothDevice> devices = getPairedDevices();
            if (devices.isEmpty()) {
                new AlertDialog.Builder(activity)
                        .setTitle("No Paired Printers Found")
                        .setMessage("Pair your 58mm/80mm Bluetooth thermal printer in Android Bluetooth Settings, then try again.")
                        .setPositiveButton("OK", null)
                        .show();
                return;
            }

            String savedAddress = getSavedPrinterAddress();
            String[] labels = new String[devices.size()];
            int checkedIdx = -1;
            for (int i = 0; i < devices.size(); i++) {
                BluetoothDevice d = devices.get(i);
                String dName = d.getName() != null ? d.getName() : "Bluetooth Printer";
                labels[i] = dName + "\n(" + d.getAddress() + ")";
                if (d.getAddress().equals(savedAddress)) {
                    checkedIdx = i;
                }
            }

            final int[] selected = {checkedIdx >= 0 ? checkedIdx : 0};
            new AlertDialog.Builder(activity)
                    .setTitle("Select Bluetooth Thermal Printer")
                    .setSingleChoiceItems(labels, selected[0], (dialog, which) -> selected[0] = which)
                    .setPositiveButton("Use Printer", (dialog, which) -> {
                        BluetoothDevice chosen = devices.get(selected[0]);
                        String name = chosen.getName() != null ? chosen.getName() : "Thermal Printer";
                        String addr = chosen.getAddress();
                        savePrinter(name, addr);
                        if (callback != null) {
                            callback.onSelected(name, addr);
                        }
                    })
                    .setNegativeButton("Cancel", null)
                    .show();
        });
    }

    @SuppressLint("MissingPermission")
    public void printReceipt(String receiptText, String printerAddress, PrintCallback callback) {
        executor.execute(() -> {
            BluetoothAdapter adapter = getAdapter();
            if (adapter == null) {
                notifyCallback(callback, false, "Bluetooth is not supported on this device.");
                return;
            }
            if (!hasBluetoothConnectPermission()) {
                notifyCallback(callback, false, "Bluetooth permission not granted.");
                return;
            }
            if (!adapter.isEnabled()) {
                notifyCallback(callback, false, "Please enable Bluetooth to print.");
                return;
            }

            String targetAddr = (printerAddress != null && !printerAddress.isEmpty())
                    ? printerAddress
                    : getSavedPrinterAddress();

            if (targetAddr == null || targetAddr.isEmpty()) {
                notifyCallback(callback, false, "NO_PRINTER_SELECTED");
                return;
            }

            BluetoothSocket socket = null;
            OutputStream os = null;
            try {
                BluetoothDevice device = adapter.getRemoteDevice(targetAddr);
                try {
                    adapter.cancelDiscovery();
                } catch (Exception ignored) {}

                try {
                    socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                    socket.connect();
                } catch (Exception primaryEx) {
                    // Fallback for certain generic 58mm thermal printers
                    if (socket != null) {
                        try { socket.close(); } catch (Exception ignored) {}
                    }
                    Method m = device.getClass().getMethod("createRfcommSocket", int.class);
                    socket = (BluetoothSocket) m.invoke(device, 1);
                    socket.connect();
                }

                os = socket.getOutputStream();

                // ESC/POS Initialize printer
                os.write(new byte[]{0x1B, 0x40});

                // Normalize Rupee symbol for 58mm ASCII/CP437 thermal codepages
                String normalized = (receiptText != null ? receiptText : "")
                        .replace("\u20B9", "Rs.")
                        .replace("₹", "Rs.");

                byte[] textBytes = normalized.getBytes(StandardCharsets.UTF_8);
                os.write(textBytes);

                // Feed 4 lines and issue partial cut (GS V 66 0)
                os.write("\n\n\n\n".getBytes(StandardCharsets.US_ASCII));
                os.write(new byte[]{0x1D, 0x56, 0x42, 0x00});
                os.flush();

                String devName = device.getName() != null ? device.getName() : targetAddr;
                notifyCallback(callback, true, "Printed to " + devName);
            } catch (Exception e) {
                notifyCallback(callback, false, "Print failed: " + e.getMessage());
            } finally {
                if (os != null) {
                    try { os.close(); } catch (Exception ignored) {}
                }
                if (socket != null) {
                    try { socket.close(); } catch (Exception ignored) {}
                }
            }
        });
    }

    public void printTestPage(String printerAddress, PrintCallback callback) {
        String testSlip =
                "--------------------------------\n" +
                "     SHALOM KERALA STORES       \n" +
                "   Gorakhpur, Uttar Pradesh     \n" +
                "--------------------------------\n" +
                "  BLUETOOTH PRINTER TEST SLIP   \n" +
                "  Paper Width : 58mm (32 cols)  \n" +
                "  Status      : CONNECTED OK    \n" +
                "--------------------------------\n" +
                "  Thank you for shopping!       \n" +
                "--------------------------------\n";
        printReceipt(testSlip, printerAddress, callback);
    }

    private void notifyCallback(PrintCallback callback, boolean success, String message) {
        if (callback == null) return;
        mainHandler.post(() -> callback.onResult(success, message));
    }

    public void shutdown() {
        executor.shutdownNow();
    }
}
