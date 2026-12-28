package com.vantung1606.novacity;

import android.content.Context;
import android.content.res.AssetManager;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The game on the phone. The app brings every file with it; at the start the list of the server says which of them have changed since,
 * and only those are fetched and kept. A file is known by its SHA-256, so an old or a damaged one is never used.
 */
final class Store {
    interface Progress { void at(long done, long all); }

    private static final class Entry { final String hash; final long size; Entry(String hash, long size) { this.hash = hash; this.size = size; } }

    private final AssetManager assets;
    private final File kept;
    private final String server;
    /** Fingerprint to the path inside the app. */
    private final Map<String, String> brought = new HashMap<>();
    private Map<String, Entry> own = new HashMap<>();
    private volatile Map<String, Entry> now = new HashMap<>();
    /** The rules the server sends with its pages; they hold for the copies as well. */
    private volatile String rules;

    Store(Context c, String server) {
        assets = c.getAssets();
        kept = new File(c.getFilesDir(), "game");
        this.server = server;
    }

    /** Makes the game on the phone the same as the one on the server. Not for the main thread. */
    void update(Progress progress) throws IOException {
        if (brought.isEmpty()) try (InputStream in = assets.open("game/files.json")) { own = read(in); for (Map.Entry<String, Entry> e : own.entrySet()) brought.put(e.getValue().hash, e.getKey()); }
        HttpURLConnection c = ask("files.json");
        Map<String, Entry> list;
        try {
            int code = c.getResponseCode();
            String type = c.getContentType();
            // A server from before there was a list (it answers 401 to any path it does not know): the files of the app are right as long as its first page, which names the code by fingerprint, is the server's own. Otherwise everything comes from the network, as in a browser.
            if (code == 404 || code == 401 || code == 403 || code == 200 && (type == null || !type.contains("json"))) { now = samePage() ? own : new HashMap<>(); return; }
            if (code != 200) throw new IOException("list " + code);
            rules = c.getHeaderField("Content-Security-Policy");
            try (InputStream in = c.getInputStream()) { list = read(in); }
        } finally { c.disconnect(); }
        if (!kept.isDirectory() && !kept.mkdirs()) throw new IOException("no room");
        Map<String, Entry> missing = new HashMap<>();
        Map<String, String> where = new HashMap<>();
        Set<String> used = new HashSet<>();
        long all = 0;
        for (Map.Entry<String, Entry> e : list.entrySet()) {
            Entry f = e.getValue();
            if (brought.containsKey(f.hash)) continue;
            used.add(f.hash);
            File have = new File(kept, f.hash);
            if (have.length() == f.size && have.isFile() || missing.containsKey(f.hash)) continue;
            missing.put(f.hash, f);
            where.put(f.hash, e.getKey());
            all += f.size;
        }
        if (!missing.isEmpty()) {
            final long total = all;
            AtomicLong done = new AtomicLong();
            progress.at(0, total);
            ExecutorService hands = Executors.newFixedThreadPool(4);
            try {
                List<Future<?>> jobs = new ArrayList<>();
                for (Entry f : missing.values()) jobs.add(hands.submit(() -> { fetch(where.get(f.hash), f); progress.at(done.addAndGet(f.size), total); return null; }));
                for (Future<?> j : jobs) j.get();
            } catch (ExecutionException e) { throw new IOException(e.getCause()); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IOException(e); } finally { hands.shutdownNow(); }
        }
        now = list;
        File[] old = kept.listFiles();
        if (old != null) for (File f : old) if (!used.contains(f.getName())) f.delete();
    }

    private boolean samePage() throws IOException {
        HttpURLConnection c = ask("");
        try (InputStream mine = assets.open("game/index.html")) {
            if (c.getResponseCode() != 200) throw new IOException("page " + c.getResponseCode());
            rules = c.getHeaderField("Content-Security-Policy");
            try (InputStream theirs = c.getInputStream()) { return java.util.Arrays.equals(all(mine), all(theirs)); }
        } finally { c.disconnect(); }
    }

    private static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[32768];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        return out.toByteArray();
    }

    /** The file a path of the website stands for, or null when it has to come from the server. */
    InputStream open(String path) {
        Entry f = now.get(name(path));
        if (f == null) return null;
        try { String inside = brought.get(f.hash); return inside != null ? assets.open("game/" + inside, AssetManager.ACCESS_STREAMING) : new FileInputStream(new File(kept, f.hash)); } catch (IOException e) { return null; }
    }

    String rules() { return rules; }

    static String name(String path) { return path == null || path.equals("/") || path.isEmpty() ? "index.html" : path.substring(1); }

    static String type(String name) {
        switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    private HttpURLConnection ask(String path) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/" + path).openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(20_000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        return c;
    }

    private void fetch(String path, Entry f) throws IOException {
        IOException last = null;
        for (int attempt = 0; attempt < 3; attempt++) try { fetchOnce(path, f); return; } catch (IOException e) { last = e; }
        throw last;
    }

    private void fetchOnce(String path, Entry f) throws IOException {
        File part = new File(kept, f.hash + ".part");
        HttpURLConnection c = ask(path);
        try {
            if (c.getResponseCode() != 200) throw new IOException(path + " " + c.getResponseCode());
            MessageDigest sum;
            try { sum = MessageDigest.getInstance("SHA-256"); } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) { sum.update(b, 0, n); out.write(b, 0, n); }
            }
            StringBuilder hex = new StringBuilder();
            for (byte x : sum.digest()) hex.append(String.format("%02x", x));
            if (!hex.toString().equals(f.hash)) throw new IOException(path + " differs from the list");
            if (!part.renameTo(new File(kept, f.hash))) throw new IOException("no room");
        } finally { c.disconnect(); part.delete(); }
    }

    private static Map<String, Entry> read(InputStream in) throws IOException {
        try {
            JSONObject files = new JSONObject(new String(all(in), StandardCharsets.UTF_8)).getJSONObject("files");
            Map<String, Entry> out = new HashMap<>();
            for (Iterator<String> i = files.keys(); i.hasNext(); ) {
                String k = i.next();
                JSONArray v = files.getJSONArray(k);
                String hash = v.getString(0);
                if (!hash.matches("[0-9a-f]{64}")) throw new IOException("bad list");
                out.put(k, new Entry(hash, v.getLong(1)));
            }
            return out;
        } catch (JSONException e) { throw new IOException(e); }
    }
}
