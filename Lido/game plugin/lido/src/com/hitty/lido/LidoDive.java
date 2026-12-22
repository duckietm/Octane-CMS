package com.hitty.lido;

import com.google.gson.JsonObject;

import java.util.HashSet;
import java.util.Set;

final class LidoDive {
    enum Phase { LIFT, RUN, AIR, SPLASH }

    private static final Set<String> KEYS = Set.of("a", "d", "w", "e", "s", "z", "x", "space");

    private final int id;
    private final String user;
    private final Set<String> poses = new HashSet<>();
    private Phase phase = Phase.LIFT;
    private double phaseAt;
    private double x = 545;
    private double y = 99;
    private double speed;
    private double velocity;
    private boolean tower = true;
    private boolean up = true;
    private String action = "std";
    private String lastKey = "";
    private String controlKey = "";
    private double poseAt;
    private double keyAt;
    private double flipAt;
    private double runUntil;
    private int runRevision;

    LidoDive(int id, String user, double now) {
        this.id = id;
        this.user = user;
        phaseAt = now;
        poseAt = now;
    }

    LidoDive(LidoDive previous) {
        this(previous.id, previous.user, previous.phaseAt);
        poses.addAll(previous.poses);
        phase = previous.phase;
        x = previous.x;
        y = previous.y;
        speed = previous.speed;
        velocity = previous.velocity;
        tower = previous.tower;
        up = previous.up;
        action = previous.action;
        lastKey = previous.lastKey;
        controlKey = previous.controlKey;
        poseAt = previous.poseAt;
        keyAt = previous.keyAt;
        flipAt = previous.flipAt;
        runUntil = previous.runUntil;
        runRevision = previous.runRevision;
    }

    String user() {
        return user;
    }

    void setRunning(boolean pressed, int revision, double at) {
        int requested = Math.max(0, revision);
        if (requested < runRevision) return;
        runRevision = requested;
        runUntil = pressed ? at + 1.2 : 0;
    }

    void key(String key, double at) {
        if (!KEYS.contains(key)) throw new IllegalArgumentException("Tecla no válida.");
        if (at - keyAt < .075 && key.equals(controlKey)) return;
        keyAt = at;
        controlKey = key;
        if (phase == Phase.RUN) {
            if (key.equals("a") || key.equals("d")) {
                runUntil = at + .25;
                lastKey = key;
            } else if (key.equals("space")) {
                startFlight(at, 5 + Math.max(0, (523 - x) / 22) * speed);
            }
        } else if (phase == Phase.AIR && !key.equals("space")) {
            if (key.equals("s") && at - flipAt > .5) {
                up = !up;
                flipAt = at;
            }
            action = "j" + (up ? "u" : "d") + key;
            poseAt = at;
            poses.add(key);
        }
    }

    private void startFlight(double at, double initialVelocity) {
        phase = Phase.AIR;
        phaseAt = at;
        action = "jmp";
        velocity = initialVelocity;
    }

    LidoTerrain.Tile tick(double at, LidoTerrain terrain) {
        switch (phase) {
            case LIFT -> {
                if (at - phaseAt >= 1.5) {
                    phase = Phase.RUN;
                    phaseAt = at;
                }
            }
            case RUN -> {
                speed = at <= runUntil ? Math.min(3.2, speed + .5) : Math.max(0, speed - .5);
                x -= 2 * speed;
                y += speed;
                action = speed > .01 ? "run" : "std";
                if (x <= 396) {
                    startFlight(at, 1);
                } else if (at - phaseAt > 15) {
                    phase = Phase.AIR;
                    x = 393;
                    y = 175;
                    velocity = 1;
                    action = "jmp";
                }
            }
            case AIR -> {
                x -= 2 * speed;
                y += speed - velocity;
                velocity = Math.max(-12, velocity - 1.5);
                speed = Math.max(0, speed - .08);

                if (tower && x > 393 && y >= 99 + (545 - x) / 2) {
                    y = 99 + (545 - x) / 2;
                    phase = Phase.RUN;
                    action = "std";
                    velocity = 0;
                }
                if (tower && y > 511) {
                    tower = false;
                    y = -20;
                }
                if (!tower && y >= 310 + (429 - x) / 2) {
                    y = 310 + (429 - x) / 2;
                    phase = Phase.SPLASH;
                    phaseAt = at;
                    return terrain.landing(x, y + 26);
                }
            }
            case SPLASH -> { }
        }
        return null;
    }

    boolean finished(double at) {
        return phase == Phase.SPLASH && at - phaseAt > 1.5;
    }

    int poseCount() {
        return poses.size();
    }

    JsonObject snapshot() {
        JsonObject result = new JsonObject();
        result.addProperty("id", id);
        result.addProperty("user", user);
        result.addProperty("phase", phase.name().toLowerCase(java.util.Locale.ROOT));
        result.addProperty("phaseAt", phaseAt);
        result.addProperty("view", tower ? "tower" : "diving");
        result.addProperty("x", x);
        result.addProperty("y", y);
        result.addProperty("speed", speed);
        result.addProperty("velocity", velocity);
        result.addProperty("up", up);
        result.addProperty("action", action);
        if (poses.isEmpty()) {
            result.add("poses", new com.google.gson.JsonArray());
        } else {
            JsonObject poseState = new JsonObject();
            for (String pose : poses) poseState.addProperty(pose, true);
            result.add("poses", poseState);
        }
        result.addProperty("lastKey", lastKey);
        result.addProperty("poseAt", poseAt);
        result.addProperty("keyAt", keyAt);
        result.addProperty("runUntil", runUntil);
        result.addProperty("runRevision", runRevision);
        if (!controlKey.isEmpty()) result.addProperty("controlKey", controlKey);
        if (flipAt > 0) result.addProperty("flipAt", flipAt);
        return result;
    }
}
