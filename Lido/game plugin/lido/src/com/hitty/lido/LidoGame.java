package com.hitty.lido;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static com.hitty.lido.LidoTerrain.Tile;

final class LidoGame {
    private static final double WALK = .3;
    private static final double TICK = .1;
    private static final Set<String> ACTIONS = Set.of(
        "state", "join", "leave", "move", "area", "swimsuit", "queue", "cancel", "key", "rate", "run"
    );
    private static final Set<String> SUITS = Set.of("#de3d35", "#48a9df", "#e8cd36", "#5cab49", "#9c5ec4");
    private static final Tile DIVING_ENTRANCE = new Tile(9, 21);
    private static final Tile LIFT = new Tile(26, 4);
    private static final Tile QUEUE_ENTRANCE = new Tile(21, 9);
    private static final List<Tile> QUEUE = List.of(
        LIFT, new Tile(26, 5), new Tile(26, 6), new Tile(26, 7), new Tile(25, 7),
        new Tile(24, 7), new Tile(23, 7), new Tile(22, 7), new Tile(21, 7), new Tile(21, 8), QUEUE_ENTRANCE
    );

    record User(int id, String name, String figure) {}

    private static final class Player {
        final int id;
        final String name;
        String figure;
        String area = "diving";
        Tile location = DIVING_ENTRANCE;
        Tile from = location;
        final ArrayDeque<Tile> path = new ArrayDeque<>();
        double stepAt;
        double seen;
        int direction = 2;
        int seq;
        boolean swimsuit;
        String suit = "#de3d35";
        Boolean joinQueue;
        Integer suitPrompt;

        Player(User user, double at) {
            id = user.id();
            int end = user.name().offsetByCodePoints(0, Math.min(25, user.name().codePointCount(0, user.name().length())));
            name = user.name().substring(0, end);
            figure = user.figure();
            stepAt = at;
            seen = at;
        }

        Player(Player previous) {
            id = previous.id;
            name = previous.name;
            figure = previous.figure;
            area = previous.area;
            location = previous.location;
            from = previous.from;
            path.addAll(previous.path);
            stepAt = previous.stepAt;
            seen = previous.seen;
            direction = previous.direction;
            seq = previous.seq;
            swimsuit = previous.swimsuit;
            suit = previous.suit;
            joinQueue = previous.joinQueue;
            suitPrompt = previous.suitPrompt;
        }

        void moveTo(Tile tile, double at) {
            location = tile;
            from = tile;
            path.clear();
            stepAt = at;
        }

        JsonObject snapshot(Gson gson) {
            JsonObject player = new JsonObject();
            player.addProperty("id", id);
            player.addProperty("name", name);
            player.addProperty("figure", figure);
            player.addProperty("area", area);
            player.addProperty("x", location.x());
            player.addProperty("y", location.y());
            player.add("from", gson.toJsonTree(coordinates(from)));
            player.addProperty("stepAt", stepAt);
            player.add("path", gson.toJsonTree(path.stream().map(LidoGame::coordinates).toList()));
            player.addProperty("direction", direction);
            player.addProperty("swimsuit", swimsuit);
            player.addProperty("suit", suit);
            player.addProperty("seq", seq);
            if (joinQueue != null) player.addProperty("joinQueue", joinQueue);
            if (suitPrompt != null) player.addProperty("suitPrompt", suitPrompt);
            return player;
        }
    }

    private static final class Rating {
        final int id;
        final String player;
        final String name;
        final int poses;
        final double until;
        final Map<Integer, Integer> votes = new LinkedHashMap<>();

        Rating(int id, String player, String name, int poses, double until) {
            this.id = id;
            this.player = player;
            this.name = name;
            this.poses = poses;
            this.until = until;
        }

        Rating(Rating previous) {
            this(previous.id, previous.player, previous.name, previous.poses, previous.until);
            votes.putAll(previous.votes);
        }

        JsonObject snapshot(Gson gson) {
            JsonObject result = new JsonObject();
            result.addProperty("id", id);
            result.addProperty("user", player);
            result.addProperty("name", name);
            result.addProperty("poses", poses);
            result.addProperty("until", until);
            result.add("votes", votes.isEmpty() ? new JsonArray() : gson.toJsonTree(votes));
            return result;
        }
    }

    private final Gson gson = new Gson();
    private final Map<String, LidoTerrain> maps;
    private final Map<Integer, Player> players = new LinkedHashMap<>();
    private final List<Integer> queue = new ArrayList<>();
    private LidoDive dive;
    private Rating lastDive;
    private int serial;
    private double tick = Double.NaN;

    LidoGame(JsonObject pool, JsonObject diving) {
        maps = Map.of("pool", new LidoTerrain(pool), "diving", new LidoTerrain(diving));
    }

    synchronized JsonObject request(User user, JsonObject input, double now) {
        Map<Integer, Player> previousPlayers = new LinkedHashMap<>();
        players.forEach((id, player) -> previousPlayers.put(id, new Player(player)));
        List<Integer> previousQueue = new ArrayList<>(queue);
        LidoDive previousDive = dive == null ? null : new LidoDive(dive);
        Rating previousRating = lastDive == null ? null : new Rating(lastDive);
        int previousSerial = serial;
        double previousTick = tick;
        try {
            return process(user, input, now);
        } catch (IllegalArgumentException error) {
            players.clear();
            players.putAll(previousPlayers);
            queue.clear();
            queue.addAll(previousQueue);
            dive = previousDive;
            lastDive = previousRating;
            serial = previousSerial;
            tick = previousTick;
            throw error;
        }
    }

    private JsonObject process(User user, JsonObject input, double now) {
        int id = user.id();
        String action = string(input, "action", "state");
        if (id < 1 || !ACTIONS.contains(action)) throw new IllegalArgumentException("Acción no válida.");
        if (Double.isNaN(tick)) tick = now;
        players.values().removeIf(player -> now - player.seen > 12);
        queue.removeIf(queued -> !players.containsKey(queued));
        if (dive != null && !players.containsKey(Integer.valueOf(dive.user()))) dive = null;

        if (action.equals("state") && diving(id) && isBoolean(input.get("running"))) {
            dive.setRunning(input.get("running").getAsBoolean(), integer(input, "revision", 0), now);
        }
        advance(now);

        if (action.equals("leave")) {
            players.remove(id);
            queue.remove(Integer.valueOf(id));
            if (diving(id)) dive = null;
        } else {
            Player player = players.get(id);
            if (player == null) {
                if (players.size() >= 50) throw new IllegalArgumentException("La piscina está llena.");
                player = new Player(user, now);
                players.put(id, player);
            }
            player.seen = now;
            player.figure = user.figure();
            int next = integer(input, "seq", 0);
            if (next < 0) throw new IllegalArgumentException("Secuencia no válida.");
            if (!action.equals("state") && !action.equals("join") && next > player.seq) {
                player.seq = next;
                apply(action, player, input, now);
            }
        }

        startNext(now);
        return snapshot(id, now);
    }

    private void apply(String action, Player player, JsonObject input, double now) {
        boolean diving = diving(player.id);
        switch (action) {
            case "move" -> { if (!diving) move(player, input, now); }
            case "area" -> {
                if (!diving) {
                    String area = string(input, "area", "");
                    Tile spawn = map(area).spawn();
                    player.area = area;
                    player.location = spawn;
                    player.from = spawn;
                    player.path.clear();
                    removeFromQueue(player);
                }
            }
            case "swimsuit" -> { if (!diving) changeSwimsuit(player, input, now); }
            case "queue" -> { if (!diving) joinQueue(player, now); }
            case "cancel" -> {
                player.path.clear();
                removeFromQueue(player);
                if (diving) {
                    dive = null;
                    player.location = player.from = new Tile(20, 7);
                }
            }
            case "run" -> {
                if (diving) {
                    JsonElement pressed = input.get("pressed");
                    if (!isBoolean(pressed)) throw new IllegalArgumentException("Control no válido.");
                    dive.setRunning(pressed.getAsBoolean(), integer(input, "revision", 0), now);
                }
            }
            case "key" -> {
                if (diving) dive.key(string(input, "key", "").toLowerCase(java.util.Locale.ROOT), now);
            }
            case "rate" -> rate(player, input, now);
            default -> { }
        }
    }

    private void move(Player player, JsonObject input, double now) {
        int x = integer(input, "x", -1);
        int y = integer(input, "y", -1);
        if (x < 0 || y < 0 || x > 48 || y > 48) throw new IllegalArgumentException("Casilla no válida.");
        Tile target = new Tile(x, y);
        Tile next = player.path.peekFirst();
        Tile start = next == null ? player.location : next;
        List<Tile> rest = map(player.area).path(start, target, player.swimsuit);
        if (!rest.isEmpty() || start.equals(target)) {
            player.path.clear();
            if (next != null) player.path.add(next);
            else {
                player.from = player.location;
                player.stepAt = now;
            }
            player.path.addAll(rest);
        }
        removeFromQueue(player);
    }

    private void changeSwimsuit(Player player, JsonObject input, double now) {
        JsonElement remove = input.get("remove");
        boolean removing = remove != null && !remove.isJsonNull() && !remove.getAsString().isEmpty()
            && !Set.of("false", "0").contains(remove.getAsString());
        if (map(player.area).height(player.location) < 7 && removing) {
            throw new IllegalArgumentException("Sal del agua para cambiarte.");
        }
        String suit = string(input, "suit", "#de3d35");
        if (!SUITS.contains(suit)) throw new IllegalArgumentException("Bañador no válido.");
        player.swimsuit = !removing;
        player.suit = suit;
        player.suitPrompt = null;
        if (player.swimsuit && player.area.equals("diving") && player.location.equals(LIFT)) arrive(player, now);
    }

    private void joinQueue(Player player, double now) {
        if (!player.swimsuit || !player.area.equals("diving")) {
            throw new IllegalArgumentException("Ponte un bañador antes de entrar al trampolín.");
        }
        if (queue.size() >= 10) throw new IllegalArgumentException("La cola del trampolín está llena.");
        if (queue.contains(player.id)) return;
        List<Tile> path = map("diving").path(player.location, QUEUE_ENTRANCE, true);
        if (path.isEmpty() && !player.location.equals(QUEUE_ENTRANCE)) {
            throw new IllegalArgumentException("Acércate a la cola del trampolín desde la terraza.");
        }
        player.path.clear();
        player.path.addAll(path);
        player.from = player.location;
        player.stepAt = now;
        player.joinQueue = true;
    }

    private void rate(Player player, JsonObject input, double now) {
        int vote = integer(input, "value", 0);
        if (lastDive == null || integer(input, "diveId", 0) != lastDive.id
                || lastDive.player.equals(Integer.toString(player.id)) || now > lastDive.until
                || vote < 1 || vote > 10 || !player.area.equals("diving")) {
            throw new IllegalArgumentException("Votación no disponible.");
        }
        lastDive.votes.put(player.id, vote);
    }

    private boolean arrive(Player player, double at) {
        Tile position = player.location;
        if (player.area.equals("diving") && position.x() - position.y() <= -13 && map("diving").height(position) >= 7) {
            transfer(player, "pool", new Tile(24, 9), 6, at);
            return true;
        }
        if (player.area.equals("pool") && position.x() == 25 && (position.y() == 9 || position.y() == 10)) {
            transfer(player, "diving", DIVING_ENTRANCE, 2, at);
            return true;
        }
        LidoTerrain terrain = map(player.area);
        if (terrain.hasBooth(position) && player.path.isEmpty()) {
            player.suitPrompt = ++serial;
            return true;
        }
        if (!player.area.equals("diving") || !terrain.hasLift(position)) return false;
        if (!player.swimsuit) {
            player.path.clear();
            player.joinQueue = false;
            player.suitPrompt = ++serial;
            return true;
        }
        if (!queue.contains(player.id) && queue.size() < 10) {
            queue.add(player.id);
            player.path.clear();
            player.joinQueue = false;
            return true;
        }
        return false;
    }

    private void transfer(Player player, String area, Tile tile, int direction, double at) {
        player.area = area;
        player.direction = direction;
        player.moveTo(tile, at);
        removeFromQueue(player);
    }

    private void advance(double now) {
        for (Player player : players.values()) {
            while (!player.path.isEmpty() && now - player.stepAt >= WALK) {
                player.from = player.location;
                player.location = player.path.removeFirst();
                player.stepAt += WALK;
                int dx = player.location.x() - player.from.x();
                int dy = player.location.y() - player.from.y();
                if (dx > 0) player.direction = 2 + Integer.signum(dy);
                else if (dx < 0) player.direction = 6 - Integer.signum(dy);
                else player.direction = dy > 0 ? 4 : 0;
                if (arrive(player, player.stepAt)) break;
            }
            if (player.path.isEmpty() && Boolean.TRUE.equals(player.joinQueue)) {
                player.joinQueue = false;
                if (!queue.contains(player.id)) queue.add(player.id);
            }
        }

        int steps = Math.min(1200, (int) Math.floor((now - tick) / TICK + 1e-5));
        for (int i = 0; i < steps; i++) {
            tick += TICK;
            if (dive == null) continue;
            Tile landing = dive.tick(tick, map("diving"));
            if (landing != null) {
                Player swimmer = players.get(Integer.valueOf(dive.user()));
                swimmer.moveTo(landing, tick);
                swimmer.direction = 4;
                lastDive = new Rating(dive.snapshot().get("id").getAsInt(), dive.user(), swimmer.name, dive.poseCount(), tick + 12);
            }
            if (dive.finished(tick)) dive = null;
        }
        if (steps >= 1200) tick = now;
    }

    private void startNext(double now) {
        for (int i = 0; i < queue.size(); i++) {
            Player player = players.get(queue.get(i));
            Tile spot = QUEUE.get(Math.min(QUEUE.size() - 1, i + (dive == null ? 0 : 1)));
            if (player.path.isEmpty() && !player.location.equals(spot)) {
                player.path.addAll(map("diving").path(player.location, spot, true));
                player.stepAt = now;
            }
        }
        if (dive == null && !queue.isEmpty()) {
            Player first = players.get(queue.get(0));
            if (first.location.equals(LIFT)) {
                queue.remove(0);
                first.path.clear();
                dive = new LidoDive(++serial, Integer.toString(first.id), now);
            }
        }
    }

    private LidoTerrain map(String area) {
        LidoTerrain terrain = maps.get(area);
        if (terrain == null) throw new IllegalArgumentException("Zona no válida.");
        return terrain;
    }

    private boolean diving(int id) {
        return dive != null && dive.user().equals(Integer.toString(id));
    }

    private void removeFromQueue(Player player) {
        queue.remove(Integer.valueOf(player.id));
        player.joinQueue = false;
    }

    private JsonObject snapshot(int id, double now) {
        JsonObject result = new JsonObject();
        JsonArray playerStates = new JsonArray();
        for (Player player : players.values()) playerStates.add(player.snapshot(gson));
        result.addProperty("now", now);
        result.addProperty("me", id);
        result.add("players", playerStates);
        result.add("queue", gson.toJsonTree(queue));
        result.add("dive", dive == null ? JsonNull.INSTANCE : dive.snapshot());
        result.add("lastDive", lastDive == null ? JsonNull.INSTANCE : lastDive.snapshot(gson));
        result.addProperty("tick", tick);
        result.add("chat", new JsonArray());
        return result;
    }

    private static List<Integer> coordinates(Tile tile) {
        return List.of(tile.x(), tile.y());
    }

    private static boolean isBoolean(JsonElement value) {
        return value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isBoolean();
    }

    private static String string(JsonObject object, String key, String fallback) {
        JsonElement value = object.get(key);
        if (value == null || value.isJsonNull()) return fallback;
        if (!value.isJsonPrimitive()) throw new IllegalArgumentException("Valor no válido.");
        return value.getAsString();
    }

    private static int integer(JsonObject object, String key, int fallback) {
        String value = string(object, key, null);
        if (value == null) return fallback;
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Número no válido.");
        }
    }
}
