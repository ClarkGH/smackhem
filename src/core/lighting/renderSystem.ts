import type {
    MeshHandle,
    Renderer,
    SkyState,
    TextureHandle,
} from '../../services/renderer';
import type { Camera } from '../camera';
import type { GameState } from '../gameState';
import type { BattleState } from '../battle/battle';
import { BATTLE_SPRITE_SIZE } from '../battle/battleField';
import { getSpriteId, isDefeated } from '../combat';
import type { DebugSettings } from '../settings/debugSettings';
import { World } from '../world';
import EnvironmentSystem from './environment';
import { Vec3, Mat4, Flags } from '../../types/common';
import { getCameraMatrixInto, INSTANCE_CHARACTER_SIZE } from '../camera';
import {
    SCENES, SCENE_BEZEL_COLOR, SCENE_GAME_AREA_COLOR, SCENE_HEIGHT_PX, SCENE_ORDER_PLAYER, SCENE_SPRITE_SIZE, SCENE_WIDTH_PX,
    fillDrawOrder, type LaneBox, type Scene,
} from '../scene';
import { dx } from '../lane';
import { firstBlockLeft, layerRing } from '../parallax';
import { SHADOW_STRIPS, shadowStrip, type ShadowBody } from '../sceneShadow';
import type { Settings } from '../settings/settings';
import {
    matrixMultiplyInto, orthographic, fitLogicalOrtho, projectPointInto, type OrthoBounds,
} from '../math/mathHelpers';

// The lane's back edge on screen: a point at depth z and height y lands at BACK_Y + z - y (scene spike, The lane)
export const SCENE_BACK_Y = 360;
// Floor lines across the lane, so walking visibly scrolls. Must divide every scene's ring, or the seam shows as a gap.
export const SCENE_MARKER_SPACING = 100;
export const SCENE_MARKER_WIDTH = 2;
const SCENE_MARKER_COLOR: Readonly<Vec3> = { x: 0.25, y: 0.25, z: 0.25 };
// Light enough for a near-black shadow to show on
const SCENE_FLOOR_COLOR: Readonly<Vec3> = { x: 0.1, y: 0.1, z: 0.1 };
// One color for every placeholder until the 0.5.0 sprites
export const SCENE_PLACEHOLDER_COLOR: Readonly<Vec3> = { x: 0.7, y: 0.7, z: 0.7 };
export const SCENE_SHADOW_COLOR: Readonly<Vec3> = { x: 0.02, y: 0.02, z: 0.02 };
// How far above a box's top the prompt is anchored, in the scene's units
export const SCENE_PROMPT_OFFSET = 8;

// The middle of a box's top edge on the scene's screen, in its logical units: drawing and the prompt both use it.
// Its bottom edge sits at its front face, where collision stops you.
export const sceneBoxTop = (
    box: Readonly<LaneBox>,
    cameraX: number,
    ring: number,
    out: { x: number; y: number },
): void => {
    const { center, half } = box;
    // eslint-disable-next-line no-param-reassign
    out.x = SCENE_WIDTH_PX / 2 + dx(center.x, cameraX, ring);
    // eslint-disable-next-line no-param-reassign
    out.y = SCENE_BACK_Y + center.z + half.z - (center.y + half.y);
};

// The sky colors copied from the palette each frame, listed once rather than every frame (M-1)
const SKY_COLOR_FIELDS = ['horizon', 'upper', 'zenith', 'glow', 'cloudLight', 'cloudMid', 'cloudShadow'] as const;

// Blob shadows: a disc a bit narrower than the sprite and shallower front to back, almost flat,
// lifted just off the floor so it doesn't flicker into it, and nearly black
const BLOB_SHADOW_WIDTH = 0.8;
const BLOB_SHADOW_DEPTH = 0.5;
const BLOB_SHADOW_THICKNESS = 0.02;
const BLOB_SHADOW_LIFT = 0.01;
const BLOB_SHADOW_COLOR: Vec3 = { x: 0.04, y: 0.04, z: 0.06 };

export default class RenderSystem {
    // PERFORMANCE: Pre-allocated matrices isolated to the drawing context
    private readonly sceneSpriteMVP: Mat4;

    private readonly billboardTransform: Mat4;

    private readonly sceneSpriteTransform: Mat4;

    private readonly sceneOrthoProj: Mat4;

    // Item indices back to front, SCENE_ORDER_PLAYER for you. Refilled each frame (M-1)
    private readonly sceneOrder: number[] = [];

    // Billboard facing, handed to the renderer, which copies it (M-1)
    private readonly billboardNormal: Vec3 = { x: 0, y: 0, z: 1 };

    private readonly billboardCenter: Vec3 = { x: 0, y: 0, z: 0 };

    // A debug wall box's center and size, rewritten per wall each frame (M-1)
    private readonly wallCenter: Vec3 = { x: 0, y: 0, z: 0 };

    private readonly wallScale: Vec3 = { x: 0, y: 0, z: 0 };

    // The 3D camera's view-projection, rebuilt in place every frame (M-1)
    private readonly viewProj: Mat4 = { elements: new Float32Array(16) };

    private readonly viewProjScratch = { proj: { elements: new Float32Array(16) }, view: { elements: new Float32Array(16) } };

    // projectToViewport's NDC, reused every call (M-1)
    private readonly projectScratch = { x: 0, y: 0 };

    // Whether a world frame has been drawn, so overlays have a camera to be placed with
    private hasWorldViewProj = false;

    // Billboard textures (NPCs, combatants) by asset ID. null while loading, or if the load failed.
    private readonly textures: Map<string, TextureHandle | null> = new Map();

    // Blob shadows: one flattened sphere, scaled and placed under each combatant, filled in place (M-1)
    private readonly shadowMesh: MeshHandle;

    private readonly shadowTransform: Mat4 = { elements: new Float32Array(16) };

    private readonly shadowCenter: Vec3 = { x: 0, y: 0, z: 0 };

    private readonly shadowScale: Vec3 = { x: 0, y: 0, z: 0 };

    // Handed to the renderer every frame. They point at the environment's vectors, which are
    // filled in place, so they're built once in the constructor (M-1)
    private readonly sunLight: { direction: Vec3; color: Vec3 };

    private readonly moonLight: { direction: Vec3; color: Vec3 };

    // The logical units the whole viewport shows, bezel included. Null until a scene frame is drawn
    private sceneBounds: OrthoBounds | null = null;

    private readonly boxTop = { x: 0, y: 0 };

    // The scene shadow being drawn and its current strip, refilled for each (M-1)
    private readonly shadowBody: ShadowBody = {
        x: 0, footY: 0, halfWidth: 0, height: 0, round: false,
    };

    private readonly shadowRect = {
        x: 0, y: 0, width: 0, height: 0,
    };

    // Viewport the scene projection was last built for, rebuilt only when it changes (M-1)
    private sceneOrthoWidth = 0;

    private sceneOrthoHeight = 0;

    // Filled from the palette every frame and handed to the renderer (M-1)
    private readonly sky: SkyState = {
        horizon: { x: 0, y: 0, z: 0 },
        upper: { x: 0, y: 0, z: 0 },
        zenith: { x: 0, y: 0, z: 0 },
        glow: { x: 0, y: 0, z: 0 },
        sunDirection: { x: 0, y: 1, z: 0 },
        stars: 0,
        cloudLight: { x: 0, y: 0, z: 0 },
        cloudMid: { x: 0, y: 0, z: 0 },
        cloudShadow: { x: 0, y: 0, z: 0 },
        cloudTime: 0,
        starTime: 0,
        moonDirection: { x: 0, y: -1, z: 0 },
        sunDisc: { x: 0, y: 0, z: 0 },
        moonDisc: { x: 0, y: 0, z: 0 },
        sunVisibility: 0,
        moonVisibility: 0,
    };

    constructor(
        private renderer: Renderer,
        private world: World,
        private environmentSystem: EnvironmentSystem,
        private getAspectRatio: () => number,
        // Mesh geometries passed down from core asset ownership contexts
        private wallDebugMesh: MeshHandle,
        private settings: Readonly<Settings>,
    ) {
        // Pre-allocate tracking transforms to strictly prevent garbage collection spikes
        this.sceneSpriteMVP = { elements: new Float32Array(16) };
        this.billboardTransform = { elements: new Float32Array(16) };
        this.sceneSpriteTransform = { elements: new Float32Array(16) };
        this.sceneOrthoProj = { elements: new Float32Array(16) };
        this.sunLight = { direction: environmentSystem.lightDirection, color: environmentSystem.sunColorWithVisibility };
        this.moonLight = { direction: environmentSystem.moonLightDirection, color: environmentSystem.moonColorWithVisibility };
        // A unit-wide sphere, flattened per draw. Made once, at construction.
        this.shadowMesh = renderer.createSphereMesh(0.5, 16);
    }

    private computeScaledTransform(center: Vec3, scale: Vec3, out: Mat4): void {
        const o = out.elements;
        o[0] = scale.x; o[1] = 0; o[2] = 0; o[3] = 0;
        o[4] = 0; o[5] = scale.y; o[6] = 0; o[7] = 0;
        o[8] = 0; o[9] = 0; o[10] = scale.z; o[11] = 0;
        o[12] = center.x; o[13] = center.y; o[14] = center.z; o[15] = 1;
    }

    // Every visible chunk mesh, every frame, so an indexed loop with no callback (M-1)
    private renderWorldMeshes(): void {
        const meshes = this.world.getVisibleMeshes();
        for (let i = 0; i < meshes.length; i += 1) {
            const sm = meshes[i];
            this.renderer.drawMesh(sm.mesh, sm.transform, sm.color);
        }
    }

    private renderBoundaryWireframe(wallDebugTransform: Mat4, WALL_DEBUG_COLOR: Vec3): void {
        if (!this.renderer.getWireframeEnabled?.()) return;

        const walls = this.world.getBoundaryWallAABBs();
        const center = this.wallCenter;
        const scale = this.wallScale;
        for (let i = 0; i < walls.length; i += 1) {
            const wall = walls[i];
            center.x = (wall.min.x + wall.max.x) / 2;
            center.y = (wall.min.y + wall.max.y) / 2;
            center.z = (wall.min.z + wall.max.z) / 2;
            scale.x = wall.max.x - wall.min.x;
            scale.y = wall.max.y - wall.min.y;
            scale.z = wall.max.z - wall.min.z;
            this.computeScaledTransform(center, scale, wallDebugTransform);
            this.renderer.drawMesh(this.wallDebugMesh, wallDebugTransform, WALL_DEBUG_COLOR, true);
        }
    }

    /**
     * A quad at center, facing the camera. Upright (tilt off), it only turns around the vertical axis,
     * so looking down squashes it. Tilted, it also leans back to face the camera fully: full height, but it
     * leans away from its feet (battle.md, Drawing the fight).
     */
    private drawBillboard(texture: TextureHandle, center: Vec3, size: number, camera: Camera, tilt: boolean): void {
        // The direction to the camera: n, a unit vector. Flat (no y) when upright.
        const n = this.billboardNormal;
        n.x = camera.position.x - center.x;
        n.y = tilt ? camera.position.y - center.y : 0;
        n.z = camera.position.z - center.z;
        const flat = Math.sqrt(n.x * n.x + n.z * n.z);
        const length = Math.sqrt(flat * flat + n.y * n.y);
        // Straight above or on top of it, there's no "towards the camera" across the floor: face +z, upright
        if (flat < 0.001) {
            n.x = 0; n.y = 0; n.z = 1;
        } else {
            n.x /= length; n.y /= length; n.z /= length;
        }

        // The quad lies on XZ: its x runs along r, the camera's right (flat, n turned a quarter about y),
        // and its z runs along u, its up: straight up when upright, tipped back towards the camera when tilted.
        // u = r x n, which is (0, 1, 0) whenever n is flat.
        const rLength = Math.sqrt(n.x * n.x + n.z * n.z);
        const rx = -n.z / rLength;
        const rz = n.x / rLength;
        const ux = -n.y * rz;
        const uy = rz * n.x - rx * n.z;
        const uz = rx * n.y;
        const m = this.billboardTransform.elements;
        m[0] = rx * size; m[1] = 0; m[2] = rz * size; m[3] = 0;
        m[4] = 0; m[5] = 0; m[6] = 0; m[7] = 0;
        m[8] = ux * size; m[9] = uy * size; m[10] = uz * size; m[11] = 0;
        m[12] = center.x; m[13] = center.y; m[14] = center.z; m[15] = 1;

        this.renderer.drawTexturedQuad(texture, this.billboardTransform, n);
    }

    // A billboard's texture once loaded, starting the load the first time it's asked for
    private textureFor(assetId: string): TextureHandle | null {
        if (!this.textures.has(assetId)) this.loadTexture(assetId);
        return this.textures.get(assetId) ?? null;
    }

    // Draws a billboard standing on base, once its texture has loaded. The quad is centered on its origin.
    private drawStanding(assetId: string, base: Vec3, size: number, camera: Camera, tilt: boolean): void {
        const texture = this.textureFor(assetId);
        if (!texture) return;
        const center = this.billboardCenter;
        center.x = base.x;
        center.y = base.y + size / 2;
        center.z = base.z;
        this.drawBillboard(texture, center, size, camera, tilt);
    }

    // Every loaded NPC, except the one whose fight is on: its combatants stand in for it (renderCombatants)
    private renderNpcs(camera: Camera, inFightId: string | null, tilt: boolean): void {
        const npcs = this.world.getVisibleNpcs();
        for (let i = 0; i < npcs.length; i += 1) {
            const npc = npcs[i];
            if (npc.id !== inFightId) this.drawStanding(npc.textureId, npc.position, npc.size, camera, tilt);
        }
    }

    // Each standing combatant at its battle spot, with a blob shadow under it if switched on. The defeated leave the field.
    private renderCombatants(battle: BattleState, camera: Camera, tilt: boolean, blobShadows: boolean): void {
        const { combatants } = battle;
        for (let i = 0; i < combatants.length; i += 1) {
            const { unit, position } = combatants[i];
            if (!isDefeated(unit)) {
                if (blobShadows) this.drawBlobShadow(position, BATTLE_SPRITE_SIZE);
                this.drawStanding(getSpriteId(unit), position, BATTLE_SPRITE_SIZE, camera, tilt);
            }
        }
    }

    /**
     * A dark, flattened disc on the floor under a character. It reads at any sun angle, where a flat card's
     * real shadow under a low sun is a thin sliver (battle.md, Drawing the fight). Lifted a hair so it doesn't flicker into the floor.
     */
    private drawBlobShadow(base: Vec3, size: number): void {
        const center = this.shadowCenter;
        center.x = base.x;
        center.y = base.y + BLOB_SHADOW_LIFT;
        center.z = base.z;
        const scale = this.shadowScale;
        scale.x = size * BLOB_SHADOW_WIDTH;
        scale.y = BLOB_SHADOW_THICKNESS;
        scale.z = size * BLOB_SHADOW_DEPTH;
        this.computeScaledTransform(center, scale, this.shadowTransform);
        this.renderer.drawMesh(this.shadowMesh, this.shadowTransform, BLOB_SHADOW_COLOR);
    }

    // A failed load stays null, so it's tried once and the billboard just isn't drawn
    private loadTexture(assetId: string): void {
        this.textures.set(assetId, null);
        this.renderer.loadTexture(assetId)
            .then((texture) => { this.textures.set(assetId, texture); })
            .catch((error) => { console.error(`Failed to load billboard texture '${assetId}':`, error); });
    }

    // Everything standing in the lane, you included, back to front by z
    private drawSceneStanding(
        scene: Readonly<Scene>,
        flags: Readonly<Flags>,
        position: Readonly<Vec3>,
        texture: TextureHandle | null,
    ): void {
        const order = this.sceneOrder;
        fillDrawOrder(order, scene, flags, position.z);
        // All of them first, so a shadow never falls on top of something standing
        for (let i = 0; i < order.length; i += 1) {
            if (order[i] !== SCENE_ORDER_PLAYER || texture) this.drawSceneShadow(scene, order[i], position);
        }
        for (let i = 0; i < order.length; i += 1) {
            const entry = order[i];
            if (entry === SCENE_ORDER_PLAYER) {
                if (texture) this.drawScenePlayer(texture, position);
            } else {
                this.drawSceneBox(scene.interactables[entry].box, position.x, scene.ring);
            }
        }
    }

    private drawSceneShadow(scene: Readonly<Scene>, entry: number, position: Readonly<Vec3>): void {
        const { shadowBody: body, shadowRect: rect } = this;
        if (entry === SCENE_ORDER_PLAYER) {
            body.x = SCENE_WIDTH_PX / 2;
            body.footY = SCENE_BACK_Y + position.z;
            body.halfWidth = SCENE_SPRITE_SIZE / 2;
            body.height = SCENE_SPRITE_SIZE;
            body.round = true;
        } else {
            const { box } = scene.interactables[entry];
            const { boxTop } = this;
            sceneBoxTop(box, position.x, scene.ring, boxTop);
            body.x = boxTop.x;
            body.footY = boxTop.y + box.half.y * 2;
            body.halfWidth = box.half.x;
            body.height = box.half.y * 2;
            body.round = false;
        }
        for (let i = 0; i < SHADOW_STRIPS; i += 1) {
            shadowStrip(i, body, scene.light, rect);
            if (rect.x < SCENE_WIDTH_PX && rect.x + rect.width > 0) {
                this.renderer.fillRect?.(rect.x, rect.y, rect.width, rect.height, SCENE_SHADOW_COLOR);
            }
        }
    }

    // Flat and front-on
    private drawSceneBox(box: Readonly<LaneBox>, cameraX: number, ring: number): void {
        const { half } = box;
        const { boxTop } = this;
        sceneBoxTop(box, cameraX, ring, boxTop);
        // Any part on screen: the clip trims the rest
        if (boxTop.x + half.x < 0 || boxTop.x - half.x > SCENE_WIDTH_PX) return;
        this.renderer.fillRect?.(boxTop.x - half.x, boxTop.y, half.x * 2, half.y * 2, SCENE_PLACEHOLDER_COLOR);
    }

    private drawScenePlayer(texture: TextureHandle, position: Readonly<Vec3>): void {
        const spriteSize = SCENE_SPRITE_SIZE;
        const m = this.sceneSpriteTransform.elements;
        m[0] = spriteSize; m[1] = 0; m[2] = 0; m[3] = 0;
        m[4] = 0; m[5] = spriteSize; m[6] = 0; m[7] = 0;
        m[8] = 0; m[9] = 0; m[10] = 1; m[11] = 0;
        // The camera follows you along x, so you're always in the middle: what scrolls is everything else.
        // The quad is centered on its position, so its middle sits half a sprite above the feet.
        m[12] = SCENE_WIDTH_PX / 2;
        m[13] = SCENE_BACK_Y + position.z - position.y - spriteSize / 2;
        m[14] = -0.5; m[15] = 1;

        matrixMultiplyInto(this.sceneOrthoProj, this.sceneSpriteTransform, this.sceneSpriteMVP);
        this.renderer.drawScreenQuad(texture, this.sceneSpriteMVP);
    }

    // Far to near, standing on the lane's back edge. Under Reduced Motion, always as seen from 0, so nothing slides.
    private drawSceneBackdrop(scene: Readonly<Scene>, cameraX: number): void {
        const viewX = this.settings.reducedMotion ? 0 : cameraX;
        for (let i = 0; i < scene.backdrop.length; i += 1) {
            const { scroll, color, blocks } = scene.backdrop[i];
            const repeat = layerRing(scene.ring, scroll);
            for (let j = 0; j < blocks.length; j += 1) {
                const { width, height } = blocks[j];
                for (let left = firstBlockLeft(blocks[j], scroll, viewX, scene.ring); left < SCENE_WIDTH_PX; left += repeat) {
                    this.renderer.fillRect?.(left, SCENE_BACK_Y - height, width, height, color);
                }
            }
        }
    }

    // The floor to the bottom of the screen, then lines across the lane every SCENE_MARKER_SPACING,
    // placed through dx so they run on across the seam, then the back and front edges
    private drawSceneFloor(scene: Readonly<Scene>, cameraX: number): void {
        const middle = SCENE_WIDTH_PX / 2;
        const half = SCENE_MARKER_WIDTH / 2;
        this.renderer.fillRect?.(0, SCENE_BACK_Y, SCENE_WIDTH_PX, SCENE_HEIGHT_PX - SCENE_BACK_Y, SCENE_FLOOR_COLOR);
        // Any part on screen: the clip trims the rest
        const reach = middle + half;
        for (let spot = 0; spot < scene.ring; spot += SCENE_MARKER_SPACING) {
            const offset = dx(spot, cameraX, scene.ring);
            if (Math.abs(offset) <= reach) {
                this.renderer.fillRect?.(middle + offset - half, SCENE_BACK_Y, SCENE_MARKER_WIDTH, scene.depth, SCENE_MARKER_COLOR);
            }
        }
        this.renderer.fillRect?.(0, SCENE_BACK_Y - half, SCENE_WIDTH_PX, SCENE_MARKER_WIDTH, SCENE_MARKER_COLOR);
        this.renderer.fillRect?.(0, SCENE_BACK_Y + scene.depth - half, SCENE_WIDTH_PX, SCENE_MARKER_WIDTH, SCENE_MARKER_COLOR);
    }

    // Where a scene point (logical units) lands on screen, 0..1 across the viewport with y down: the bezel is
    // accounted for. False until a scene frame has been drawn, like projectToViewport
    public projectSceneToViewport(x: number, y: number, out: { x: number; y: number }): boolean {
        const bounds = this.sceneBounds;
        if (!bounds) return false;
        out.x = (x - bounds.left) / (bounds.right - bounds.left);
        out.y = (y - bounds.top) / (bounds.bottom - bounds.top);
        return true;
    }

    /**
     * Where a world point lands on screen, 0..1 across the viewport with y down, using this frame's camera.
     * False when it's behind the camera, or no 3D frame has been drawn yet.
     */
    public projectToViewport(point: Vec3, out: { x: number; y: number }): boolean {
        if (!this.hasWorldViewProj) return false;
        // Into a scratch, so out is left alone when the point is behind the camera
        const ndc = this.projectScratch;
        if (projectPointInto(this.viewProj, point.x, point.y, point.z, ndc) <= 0) return false;
        out.x = (ndc.x + 1) / 2;
        out.y = (1 - ndc.y) / 2;
        return true;
    }

    /**
     * Like projectToViewport, but a point off screen or behind the camera lands on the edge it's toward.
     * False only when no 3D frame has been drawn yet.
     */
    public pinToViewport(point: Vec3, out: { x: number; y: number }): boolean {
        if (!this.hasWorldViewProj) return false;
        const ndc = this.projectScratch;
        const w = projectPointInto(this.viewProj, point.x, point.y, point.z, ndc);
        // Level with the camera, w is 0 and the divide gave Infinity or NaN: only the signs are left to go by
        if (w === 0) {
            ndc.x = Math.sign(ndc.x) || 0;
            ndc.y = Math.sign(ndc.y) || 0;
        }
        const reach = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
        if (reach === 0 && w <= 0) {
            // Dead behind, no edge is nearer, so the bottom
            ndc.y = -1;
        } else if (w <= 0 || reach > 1) {
            // Behind the camera, dividing by a negative w mirrored both axes
            const toEdge = (w < 0 ? -1 : 1) / reach;
            ndc.x *= toEdge;
            ndc.y *= toEdge;
        }
        out.x = (ndc.x + 1) / 2;
        out.y = (1 - ndc.y) / 2;
        return true;
    }

    private declareLighting(focus: Vec3, shadowsEnabled: boolean): void {
        if (this.renderer.setShadowCaster) {
            this.renderer.setShadowCaster(
                this.environmentSystem.shadowLightDirection,
                shadowsEnabled ? this.environmentSystem.shadowStrength : 0,
                focus,
            );
        }
        if (this.renderer.setCelestialLighting) {
            this.renderer.setCelestialLighting(this.sunLight, this.moonLight);
        }
        if (this.renderer.setAmbientIntensity) {
            this.renderer.setAmbientIntensity(this.environmentSystem.ambientIntensity);
        }
    }

    public render(
        gameState: GameState,
        camera: Camera,
        partyMemberTexture1: TextureHandle | null,
        WALL_DEBUG_COLOR: Vec3,
        wallDebugTransform: Mat4,
        // The Debug screen's switches, or their defaults without one. Read by name, so two can't be swapped.
        debug: Readonly<DebugSettings>,
    ): void {
        const { shadows: shadowsEnabled, billboardTilt, blobShadows } = debug;
        // Before beginFrame, which clears to this frame's sky. Every mode, so the renderer
        // never holds a stale sky (scene_2d's own clear covers it).
        const { palette } = this.environmentSystem;
        for (let i = 0; i < SKY_COLOR_FIELDS.length; i += 1) {
            const field = SKY_COLOR_FIELDS[i];
            this.sky[field].x = palette[field].x; this.sky[field].y = palette[field].y; this.sky[field].z = palette[field].z;
        }
        this.sky.stars = palette.stars;
        this.sky.cloudTime = this.environmentSystem.cloudTime;
        this.sky.starTime = this.environmentSystem.starTime;
        // The sun and moon are part of the sky: drawn in the sky shader, before the clouds, so
        // clouds pass in front of them. Each fades into the sky by its visibility.
        const environment = this.environmentSystem;
        const moon = environment.moonLightDirection;
        this.sky.moonDirection.x = moon.x; this.sky.moonDirection.y = moon.y; this.sky.moonDirection.z = moon.z;
        this.sky.sunDisc.x = palette.sunDisc.x; this.sky.sunDisc.y = palette.sunDisc.y; this.sky.sunDisc.z = palette.sunDisc.z;
        this.sky.moonDisc.x = palette.moonLight.x; this.sky.moonDisc.y = palette.moonLight.y; this.sky.moonDisc.z = palette.moonLight.z;
        this.sky.sunVisibility = environment.sunVisibility;
        this.sky.moonVisibility = environment.moonVisibility;
        // Always the sun, even below the horizon (afterglow), never shadowLightDirection,
        // which switches to the moon at night and would swing the glow across the sky at dawn
        const sun = this.environmentSystem.lightDirection;
        this.sky.sunDirection.x = sun.x; this.sky.sunDirection.y = sun.y; this.sky.sunDirection.z = sun.z;
        this.renderer.setSky?.(this.sky);
        this.renderer.beginFrame();
        const discreteState = gameState.discrete;
        const interpolatedState = gameState.interpolated;

        // 1. Process 2D UI Overlay Pass
        if (discreteState.gameMode === 'scene_2d') {
            // No world underneath: the bezel and the game area cover the whole canvas
            const width = this.renderer.getViewportWidth?.() ?? 800;
            const height = this.renderer.getViewportHeight?.() ?? 600;

            if (width !== this.sceneOrthoWidth || height !== this.sceneOrthoHeight) {
                this.sceneOrthoWidth = width;
                this.sceneOrthoHeight = height;
                const bounds = fitLogicalOrtho(width, height, SCENE_WIDTH_PX, SCENE_HEIGHT_PX);
                this.sceneBounds = bounds;
                const orthoProj = orthographic(bounds.left, bounds.right, bounds.bottom, bounds.top, 0.1, 100.0);
                const orthoElements = orthoProj.elements;
                const sceneOrthoElements = this.sceneOrthoProj.elements;
                for (let i = 0; i < 16; i += 1) {
                    sceneOrthoElements[i] = orthoElements[i];
                }
            }

            // The game area's logical units from here on, so fillRect's rect is in them too
            this.renderer.setViewProjection(this.sceneOrthoProj);

            // At full strength from the first frame: no fade. The transition timer still runs,
            // for the iris wipe to draw later (scene spike, Later-phase notes)
            this.renderer.clear?.(SCENE_BEZEL_COLOR.x, SCENE_BEZEL_COLOR.y, SCENE_BEZEL_COLOR.z, 1);
            this.renderer.fillRect?.(0, 0, SCENE_WIDTH_PX, SCENE_HEIGHT_PX, SCENE_GAME_AREA_COLOR);
            // After the clear and the fill, which cover the bezel: everything from here stays inside the game area
            this.renderer.clipToRect?.(0, 0, SCENE_WIDTH_PX, SCENE_HEIGHT_PX);
            if (discreteState.sceneId) {
                const scene = SCENES[discreteState.sceneId];
                this.drawSceneBackdrop(scene, interpolatedState.scenePosition.x);
                this.drawSceneFloor(scene, interpolatedState.scenePosition.x);
                this.drawSceneStanding(scene, discreteState.flags, interpolatedState.scenePosition, partyMemberTexture1);
            }
        } else {
            const aspect = this.getAspectRatio();
            this.renderer.setViewProjection(getCameraMatrixInto(camera, aspect, this.viewProj, this.viewProjScratch));
            this.hasWorldViewProj = true;
            this.renderer.setViewPosition?.(camera.position);

            this.renderBoundaryWireframe(wallDebugTransform, WALL_DEBUG_COLOR);

            this.declareLighting(camera.position, shadowsEnabled);

            this.renderWorldMeshes();

            const { battle } = discreteState;
            this.renderNpcs(camera, battle ? battle.npcId : null, billboardTilt);
            if (battle) this.renderCombatants(battle, camera, billboardTilt, blobShadows);

            // In a fight started from the instance, the circle is out on the field as a combatant instead
            if (!battle && discreteState.instanceIsOpen && (discreteState.instanceIsTransitioning || discreteState.instanceIsActive)
                && partyMemberTexture1) {
                this.drawBillboard(partyMemberTexture1, interpolatedState.instanceCharacterPosition, INSTANCE_CHARACTER_SIZE, camera, billboardTilt);
            }
        }

        this.renderer.endFrame();
    }
}
