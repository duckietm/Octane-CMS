package com.hitty.lido;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

final class LidoTerrain {
    record Tile(int x, int y) {}

    private static final List<Tile> DIRECTIONS = List.of(
        new Tile(0, -1), new Tile(1, 0), new Tile(0, 1), new Tile(-1, 0),
        new Tile(1, -1), new Tile(1, 1), new Tile(-1, 1), new Tile(-1, -1)
    );
    private static final Set<String> PASSABLE_FURNITURE = Set.of(
        "poolEnter", "poolExit", "poolBooth", "poolLift", "queue_tile2"
    );

    private final List<String> heights = new ArrayList<>();
    private final Set<Tile> blocked = new HashSet<>();
    private final Set<Tile> ladders = new HashSet<>();
    private final Set<Tile> booths = new HashSet<>();
    private final Set<Tile> lifts = new HashSet<>();
    private final Tile spawn;
    private final double offsetX;
    private final double offsetY;

    LidoTerrain(JsonObject map) {
        for (JsonElement row : map.getAsJsonArray("heights")) {
            heights.add(row.getAsString());
        }
        for (JsonElement entry : map.getAsJsonArray("furniture")) {
            JsonObject item = entry.getAsJsonObject();
            Tile tile = new Tile(item.get("x").getAsInt(), item.get("y").getAsInt());
            String sprite = item.get("sprite").getAsString();
            if (sprite.equals("poolBooth")) booths.add(tile);
            if (sprite.equals("poolLift")) lifts.add(tile);
            if (!PASSABLE_FURNITURE.contains(sprite)) blocked.add(tile);
            if (sprite.equals("poolEnter") || sprite.equals("poolExit")) ladders.add(tile);
        }

        JsonArray entrance = map.getAsJsonArray("spawn");
        spawn = new Tile(entrance.get(0).getAsInt(), entrance.get(1).getAsInt());
        JsonObject geometry = map.getAsJsonObject("geometry");
        offsetX = geometry.get("offsetx").getAsDouble();
        offsetY = geometry.get("offsety").getAsDouble();
    }

    boolean hasBooth(Tile tile) { return booths.contains(tile); }

    boolean hasLift(Tile tile) { return lifts.contains(tile); }

    Tile spawn() {
        return spawn;
    }

    int height(Tile tile) {
        if (tile.y() < 0 || tile.y() >= heights.size()) return -1;
        String row = heights.get(tile.y());
        if (tile.x() < 0 || tile.x() >= row.length()) return -1;
        char height = row.charAt(tile.x());
        return height >= '0' && height <= '9' ? height - '0' : -1;
    }

    boolean walkable(Tile tile) {
        return height(tile) >= 0 && !blocked.contains(tile);
    }

    List<Tile> path(Tile start, Tile target, boolean swimsuit) {
        if (!walkable(target) || (!swimsuit && height(target) < 7)) return List.of();
        ArrayDeque<Tile> open = new ArrayDeque<>();
        Map<Tile, Tile> previous = new HashMap<>();
        open.add(start);
        previous.put(start, null);

        for (int count = 0; count < 2400 && !open.isEmpty(); count++) {
            Tile from = open.remove();
            if (from.equals(target)) break;
            for (Tile step : DIRECTIONS) {
                Tile to = new Tile(from.x() + step.x(), from.y() + step.y());
                if (previous.containsKey(to) || !walkable(to)) continue;
                int destinationHeight = height(to);
                if (!swimsuit && destinationHeight < 7) continue;

                int sourceHeight = Math.max(0, height(from));
                if (Math.abs(sourceHeight - destinationHeight) > 1
                        && !ladders.contains(from) && !ladders.contains(to)) continue;

                boolean diagonal = step.x() != 0 && step.y() != 0;
                if (diagonal && (!walkable(new Tile(to.x(), from.y()))
                        || !walkable(new Tile(from.x(), to.y())))) continue;

                previous.put(to, from);
                open.add(to);
            }
        }

        if (!previous.containsKey(target)) return List.of();
        List<Tile> route = new ArrayList<>();
        for (Tile tile = target; !tile.equals(start); tile = previous.get(tile)) {
            route.add(tile);
        }
        Collections.reverse(route);
        return route;
    }

    Tile landing(double screenX, double screenY) {
        Tile closest = new Tile(23, 19);
        double bestDistance = Double.POSITIVE_INFINITY;
        for (int y = 0; y < heights.size(); y++) {
            for (int x = 0; x < heights.get(y).length(); x++) {
                Tile tile = new Tile(x, y);
                int z = height(tile);
                if (z < 0 || z >= 7 || !walkable(tile)) continue;
                double projectedX = offsetX + 16 + (x - y) * 16;
                double projectedY = offsetY - 2 + (x + y) * 8 - z * 8;
                double distance = Math.abs((screenX - projectedX) / 16)
                    + Math.abs((screenY - projectedY) / 8);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    closest = tile;
                }
            }
        }
        return closest;
    }
}
