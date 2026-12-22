package com.hitty.lido;

import com.eu.habbo.Emulator;
import com.eu.habbo.habbohotel.users.Habbo;
import com.eu.habbo.plugin.HabboPlugin;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class LidoPlugin extends HabboPlugin {
    private HttpServer server;
    private ExecutorService workers;
    private LidoGame game;
    private byte[] secret;

    @Override
    public void onEnable() throws Exception {
        String key = System.getenv("HITTY_LIDO_BRIDGE_KEY");
        if (key == null || key.isBlank()) {
            Emulator.getLogging().logStart("[Hitty Lido] Puente sin configurar.");
            return;
        }
        secret = key.getBytes(StandardCharsets.UTF_8);
        int port = Integer.parseInt(System.getenv().getOrDefault("HITTY_LIDO_BRIDGE_PORT", "18134"));
        game = new LidoGame(load("pool"), load("diving"));
        workers = Executors.newFixedThreadPool(2);
        try {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 32);
            server.createContext("/lido", this::handle);
            server.setExecutor(workers);
            server.start();
        } catch (Exception failure) {
            onDisable();
            throw failure;
        }
    }

    private JsonObject load(String area) throws IOException {
        InputStream resource = getClass().getResourceAsStream("/lido/" + area + ".json");
        if (resource == null) throw new IOException("Missing Lido map " + area);
        try (InputStreamReader reader = new InputStreamReader(resource, StandardCharsets.UTF_8)) {
            return new JsonParser().parse(reader).getAsJsonObject();
        }
    }

    private void handle(HttpExchange exchange) throws IOException {
        try {
            if (!exchange.getRequestURI().getPath().equals("/lido")) {
                reply(exchange, 404, error("Ruta no disponible."));
                return;
            }
            if (!exchange.getRequestMethod().equals("POST")) {
                reply(exchange, 405, error("Usa POST."));
                return;
            }
            String supplied = exchange.getRequestHeaders().getFirst("X-Hitty-Lido-Key");
            if (supplied == null || !MessageDigest.isEqual(secret, supplied.getBytes(StandardCharsets.UTF_8))) {
                reply(exchange, 403, error("Acceso denegado."));
                return;
            }
            byte[] body = exchange.getRequestBody().readNBytes(4097);
            if (body.length > 4096) {
                reply(exchange, 413, error("Solicitud demasiado grande."));
                return;
            }
            JsonObject request = new JsonParser().parse(new String(body, StandardCharsets.UTF_8)).getAsJsonObject();
            JsonObject player = request.getAsJsonObject("user");
            LidoGame.User user = new LidoGame.User(
                player.get("id").getAsInt(), player.get("name").getAsString(), player.get("figure").getAsString()
            );
            reply(exchange, 200, game.request(user, request.getAsJsonObject("input"), System.currentTimeMillis() / 1000.0));
        } catch (com.google.gson.JsonParseException | IllegalArgumentException invalid) {
            reply(exchange, 422, error(invalid.getMessage() == null ? "Solicitud no válida." : invalid.getMessage()));
        } catch (RuntimeException failure) {
            reply(exchange, 503, error("No se pudo abrir el Lido."));
        } finally {
            exchange.close();
        }
    }

    private static JsonObject error(String message) {
        JsonObject result = new JsonObject();
        result.addProperty("error", message);
        return result;
    }

    private static void reply(HttpExchange exchange, int status, JsonObject result) throws IOException {
        byte[] bytes = result.toString().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }

    @Override
    public void onDisable() {
        if (server != null) server.stop(0);
        if (workers != null) workers.shutdownNow();
    }

    @Override
    public boolean hasPermission(Habbo habbo, String permission) {
        return false;
    }
}
