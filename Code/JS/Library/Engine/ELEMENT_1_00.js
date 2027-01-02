/*jshint browser: true */
/*jshint -W097 */
/*jshint -W117 */
/*jshint -W061 */
/*jshint -W083 */
"use strict";

/** Elements */


/**
 * format: array of objects
 * {
 *  shapeName: string shape name
 *  collisionMode: enum COLLISION_MODE
 *  occlusionType: enum COLLISION_MODE
 * }
 */

var ElementsToCompile = [];                         // required elements will be provided in asset file


const COLLISION_MODE = Object.freeze({
    NONE: "NONE",
    CELL: "CELL",               // Existing complete-grid collision.
    BOUNDS: "BOUNDS",           // Six planes generated from the element's min/max bounds.
    CONVEX: "CONVEX",           // Unique planes compiled from one convex proxy mesh.
    MESH: "MESH",               // Reserved for rare cases that truly require triangles. not used yet!!!
});

const OCCLUSION_TYPE = Object.freeze({
    PASS: "PASS",
    BLOCK: "BLOCK",
    CUSTOM: "CUSTOM",
});

const ELEMENT = {
    VERSION: "1.00",
    CSS: "color: silver",
    DEBUG: false,

    compileBoxPlanes(min, max, shapeName, collisionMode) {

        const planes = [
            {
                side: "MIN_X",
                normal: { x: -1, y: 0, z: 0 },
                d: -min.x,
            },
            {
                side: "MAX_X",
                normal: { x: 1, y: 0, z: 0 },
                d: max.x,
            },
            {
                side: "MIN_Y",
                normal: { x: 0, y: -1, z: 0 },
                d: -min.y,
            },
            {
                side: "MAX_Y",
                normal: { x: 0, y: 1, z: 0 },
                d: max.y,
            },
            {
                side: "MIN_Z",
                normal: { x: 0, y: 0, z: -1 },
                d: -min.z,
            },
            {
                side: "MAX_Z",
                normal: { x: 0, y: 0, z: 1 },
                d: max.z,
            },
        ];

        return {
            shapeName,
            collisionMode,
            sourceTriangleCount: 0,
            planeCount: planes.length,
            planes,
        };
    },
    compileCellPlanes(shapeName) {
        const min = { x: 0, y: 0, z: 0 };
        const max = { x: 1, y: 1, z: 1 };
        return this.compileBoxPlanes(min, max, shapeName, COLLISION_MODE.CELL);
    },
    compileBoundsPlanes(element, shapeName) {
        const boundingBox = this.getBoundingBox(element);
        return this.compileBoxPlanes(boundingBox.min, boundingBox.max, shapeName, COLLISION_MODE.BOUNDS);
    },
    compileElementsToPlanes(arr = ElementsToCompile) {
        for (const EL of arr) {
            const shapeName = EL.shapeName;
            const element = this[shapeName];

            element.collisionMode = EL.collisionMode;
            element.occlusionType = EL.occlusionType;
            element.passable = EL.passable;
            element.rayTargetBias = EL.rayTargetBias;

            switch (EL.collisionMode) {
                case COLLISION_MODE.NONE:
                    element.planes = null;
                    break;

                case COLLISION_MODE.CELL:
                    element.planes = this.compileCellPlanes(shapeName);
                    break;

                case COLLISION_MODE.BOUNDS:
                    element.planes = this.compileBoundsPlanes(element, shapeName);
                    break;

                case COLLISION_MODE.CONVEX:
                    element.planes = this.compileElementPlanes(element, shapeName);
                    element.planes.collisionMode = COLLISION_MODE.CONVEX;
                    break;

                case COLLISION_MODE.MESH: throw new Error(`${shapeName}: MESH collision is not implemented.`);
                default: throw new Error(`${shapeName}: unsupported collision mode ` + `${EL.collisionMode}.`);
            }
        }
    },
    readElementVertex(positions, index) {
        const offset = index * 3;
        const x = positions[offset];
        const y = positions[offset + 1];
        const z = positions[offset + 2];

        return { x, y, z };
    },
    planeDot(a, b) {
        return (a.x * b.x + a.y * b.y + a.z * b.z);
    },
    planeSubtract(a, b) {
        return {
            x: a.x - b.x,
            y: a.y - b.y,
            z: a.z - b.z,
        };
    },
    planeCross(a, b) {
        return {
            x: a.y * b.z - a.z * b.y,
            y: a.z * b.x - a.x * b.z,
            z: a.x * b.y - a.y * b.x,
        };
    },
    planeNormalize(vector) {
        const length = Math.hypot(vector.x, vector.y, vector.z);
        if (length < 1E-10) return null;

        return { x: vector.x / length, y: vector.y / length, z: vector.z / length, };
    },
    planesAreEqual(a, b) {

        const NORMAL_EPSILON = 1E-5;
        const DISTANCE_EPSILON = 1E-5;
        const normalSimilarity = this.planeDot(a.normal, b.normal);          // A dot product close to 1 means that they point in almost exactly        the same direction.
        const sameNormal = normalSimilarity >= 1 - NORMAL_EPSILON;
        const sameDistance = Math.abs(a.d - b.d) <= DISTANCE_EPSILON;

        return sameNormal && sameDistance;
    },
    compileElementPlanes(element, shapeName = "UNKNOWN") {
        const MAX_PLANES = 24;
        //const CONVEXITY_EPSILON = 1E-5;

        if (!element) throw new Error(`${shapeName}: element does not exist.`);

        const positions = element.positions;
        const indices = element.indices;
        //const vertexCount = positions.length / 3;
        const sourceTriangleCount = indices.length / 3;
        const planes = [];

        // Process one triangle at a time. Every three indices describe one triangle.
        for (let i = 0; i < indices.length; i += 3) {

            const triangleNumber = i / 3;
            const indexA = indices[i];
            const indexB = indices[i + 1];
            const indexC = indices[i + 2];

            const a = this.readElementVertex(positions, indexA, shapeName);
            const b = this.readElementVertex(positions, indexB, shapeName);
            const c = this.readElementVertex(positions, indexC, shapeName);

            // Construct two triangle edges originating from A.
            const ab = this.planeSubtract(b, a);
            const ac = this.planeSubtract(c, a);


            // The cross product produces the geometric triangle normal. Triangle winding determines its direction.
            const normal = this.planeNormalize(this.planeCross(ab, ac));

            /*
                A missing normal means the triangle has no area.
        
                Possible causes:
                - two identical vertices;
                - three collinear vertices;
                - broken indices.
            */
            if (normal === null) {
                throw new Error(
                    `${shapeName}: triangle ${triangleNumber} ` +
                    `is degenerate. Indices: ` +
                    `${indexA}, ${indexB}, ${indexC}.`
                );
            }

            /*
                Plane equation: dot(normal, point) = d
                Vertex A is on the plane, so: d = dot(normal, A)
            */
            const d = this.planeDot(normal, a);
            const candidatePlane = { normal, d, sourceTriangles: [triangleNumber], };

            /*
                A rectangular face normally contains two triangles.
                Both triangles produce the same plane, so we keep only one.
            */
            let existingPlane = null;

            for (const plane of planes) {
                if (this.planesAreEqual(candidatePlane, plane)) {
                    existingPlane = plane;
                    break;
                }
            }

            if (existingPlane) {
                existingPlane.sourceTriangles.push(triangleNumber);
            } else {
                planes.push(candidatePlane);
            }
        }

        if (this.DEBUG) {
            if (planes.length > MAX_PLANES) {
                throw new Error(
                    `${shapeName}: compiled ${planes.length} planes; ` +
                    `maximum permitted is ${MAX_PLANES}.`
                );
            }
        }

        return {
            shapeName,
            sourceTriangleCount,
            planeCount: planes.length,
            planes,
        };
    },

    getMinY(element) {
        let minY = Infinity;
        for (let i = 0; i < element.positions.length; i += 3) {
            if (element.positions[i + 1] < minY) {
                minY = element.positions[i + 1];
            }
        }
        return minY;
    },
    getExtremity(element, dim, type) {
        let offset = null;
        let sign = null;
        switch (dim) {
            case "x":
                offset = 0;
                break;
            case "y":
                offset = 1;
                break;
            case "z":
                offset = 2;
                break;
            default: throw new Error(`Wrong dimension ${dim}. x, y,z allowed.`);
        }
        switch (type) {
            case "min":
                sign = 1;
                break;
            case "max":
                sign = -1;
                break;
            default: throw new Error(`Wrong type ${type}. min, max allowed.`);
        }
        let extremity = sign * Infinity;
        for (let i = 0; i < element.positions.length; i += 3) {
            if (element.positions[i + offset] * sign < extremity * sign) {
                extremity = element.positions[i + offset];
            }
        }
        return extremity;
    },
    getBoundingBox(element) {
        if (element.boundingBox) return element.boundingBox.copy();
        const max = Array(-Infinity, -Infinity, -Infinity);
        const min = Array(Infinity, Infinity, Infinity);
        for (let i = 0; i < element.positions.length; i += 3) {
            for (let j = 0; j < 3; j++) {
                if (element.positions[i + j] < min[j]) {
                    min[j] = element.positions[i + j];
                }
                if (element.positions[i + j] > max[j]) {
                    max[j] = element.positions[i + j];
                }
            }
        }
        return new BoundingBox(max, min);
    },
    getSurfaceProjection(element, scale) {
        if (!element.boundingBox) element.boundingBox = this.getBoundingBox(element);
        const BB = element.boundingBox;
        const W = (BB.max.x - BB.min.x) * scale;
        const H = (BB.max.z - BB.min.z) * scale;
        return { W: W, H: H };
    },
    _bb_for_internal_elements() {
        for (const el of this.internalElements) {
            this[el].boundingBox = this.getBoundingBox(this[el]);
        }
    },
    internalElements: [
        "FRONT_FACE", "BACK_FACE", "RIGHT_FACE", "LEFT_FACE", "TOP_FACE", "BOTTOM_FACE",
        "CUBE", "CUBE_80", "CUBE_60", "CUBE_40", "CUBE_20", "CUBE_SM", "CUBE_CENTERED",
        "BAR", "WEDGE",
    ],
    FRONT_FACE: {
        positions: [0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0, 1.0],
        indices: [0, 1, 2, 0, 2, 3],
        textureCoordinates: [0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0],
        vertexNormals: [0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0]
    },
    BACK_FACE: {
        positions: [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0],
        indices: [0, 1, 2, 0, 2, 3],
        textureCoordinates: [1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0,],
        vertexNormals: [0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0]
    },
    RIGHT_FACE: {
        positions: [1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0],
        indices: [0, 1, 2, 0, 2, 3],
        textureCoordinates: [1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0],
        vertexNormals: [1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0]
    },
    LEFT_FACE: {
        positions: [0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0],
        indices: [0, 1, 2, 0, 2, 3],
        textureCoordinates: [0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0],
        vertexNormals: [-1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0],
    },
    TOP_FACE: {
        positions: [0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0],
        indices: [0, 2, 1, 0, 3, 2],
        textureCoordinates: [0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0],
        vertexNormals: [0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0],
    },
    BOTTOM_FACE: {
        positions: [0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0],
        indices: [0, 1, 2, 0, 2, 3],
        textureCoordinates: [0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0],
        vertexNormals: [0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0]
    },
    CUBE: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Back
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_80: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.8, 1.0, 0.0, 0.8, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 0.8, 0.0, 1.0, 0.8, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 0.8, 0.0, 0.0, 0.8, 1.0, 1.0, 0.8, 1.0, 1.0, 0.8, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 0.8, 0.0, 1.0, 0.8, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.8, 1.0, 0.0, 0.8, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 0.8, 0.0, 0.8,
            // Back
            0.0, 0.0, 0.0, 0.8, 1.0, 0.8, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 0.8, 1.0, 0.8, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 0.8, 0.0, 0.8,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_60: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.6, 1.0, 0.0, 0.6, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 0.6, 0.0, 1.0, 0.6, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 0.6, 0.0, 0.0, 0.6, 1.0, 1.0, 0.6, 1.0, 1.0, 0.6, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 0.6, 0.0, 1.0, 0.6, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.6, 1.0, 0.0, 0.6, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 0.6, 0.0, 0.6,
            // Back
            0.0, 0.0, 0.0, 0.6, 1.0, 0.6, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 0.6, 1.0, 0.6, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 0.6, 0.0, 0.6,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_40: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.4, 1.0, 0.0, 0.4, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 0.4, 0.0, 1.0, 0.4, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 0.4, 0.0, 0.0, 0.4, 1.0, 1.0, 0.4, 1.0, 1.0, 0.4, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 0.4, 0.0, 1.0, 0.4, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.4, 1.0, 0.0, 0.4, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 0.4, 0.0, 0.4,
            // Back
            0.0, 0.0, 0.0, 0.4, 1.0, 0.4, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 0.4, 1.0, 0.4, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 0.4, 0.0, 0.4,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_20: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.2, 1.0, 0.0, 0.2, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 0.2, 0.0, 1.0, 0.2, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 0.2, 0.0, 0.0, 0.2, 1.0, 1.0, 0.2, 1.0, 1.0, 0.2, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 0.2, 0.0, 1.0, 0.2, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.2, 1.0, 0.0, 0.2, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 0.2, 0.0, 0.2,
            // Back
            0.0, 0.0, 0.0, 0.2, 1.0, 0.2, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 0.2, 1.0, 0.2, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 0.2, 0.0, 0.2,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_SM: {
        positions: [
            // Front face
            0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0, 1.0,
            // Back face
            0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0,
            // Top face
            0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Bottom face
            0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Right face
            1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0, 1.0,
            // Left face
            0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Back
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Top
            0.0, 0.0, 0.05, 0.0, 0.05, 0.05, 0.0, 0.05,
            // Bottom
            0.0, 0.0, 0.05, 0.0, 0.05, 0.05, 0.0, 0.05,
            // Right
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    CUBE_CENTERED: {
        positions: [
            // Front face
            -1.0, -1.0, 1.0, 1.0, -1.0, 1.0, 1.0, 1.0, 1.0, -1.0, 1.0, 1.0,

            // Back face
            -1.0, -1.0, -1.0, -1.0, 1.0, -1.0, 1.0, 1.0, -1.0, 1.0, -1.0, -1.0,

            // Top face
            -1.0, 1.0, -1.0, -1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, -1.0,

            // Bottom face
            -1.0, -1.0, -1.0, 1.0, -1.0, -1.0, 1.0, -1.0, 1.0, -1.0, -1.0, 1.0,

            // Right face
            1.0, -1.0, -1.0, 1.0, 1.0, -1.0, 1.0, 1.0, 1.0, 1.0, -1.0, 1.0,

            // Left face
            -1.0, -1.0, -1.0, -1.0, -1.0, 1.0, -1.0, 1.0, 1.0, -1.0, 1.0, -1.0,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Back
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    BAR: {
        positions: [
            // Front face
            -1.0, -0.5, 0.5, 1.0, -0.5, 0.5, 0.8, 0.5, 0.4, -0.8, 0.5, 0.4,

            // Back face
            -1.0, -0.5, -0.5, -0.8, 0.5, -0.4, 0.8, 0.5, -0.4, 1.0, -0.5, -0.5,

            // Top face
            -0.8, 0.5, -0.4, -0.8, 0.5, 0.4, 0.8, 0.5, 0.4, 0.8, 0.5, -0.4,

            // Bottom face
            -1.0, -0.5, -0.5, 1.0, -0.5, -0.5, 1.0, -0.5, 0.5, -1.0, -0.5, 0.5,

            // Right face
            1.0, -0.5, -0.5, 0.8, 0.5, -0.4, 0.8, 0.5, 0.4, 1.0, -0.5, 0.5,

            // Left face
            -1.0, -0.5, -0.5, -1.0, -0.5, 0.5, -0.8, 0.5, 0.4, -0.8, 0.5, -0.4,
        ],
        indices: [
            0, 1, 2, 0, 2, 3, // front
            4, 5, 6, 4, 6, 7, // back
            8, 9, 10, 8, 10, 11, // top
            12, 13, 14, 12, 14, 15, // bottom
            16, 17, 18, 16, 18, 19, // right
            20, 21, 22, 20, 22, 23, // left
        ],
        textureCoordinates: [
            // Front
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Back
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Top
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Bottom
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
            // Right
            0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 0.0,
            // Left
            0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0,
        ],
        vertexNormals: [
            // Front
            0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
            // Back
            0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
            // Top
            0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
            // Bottom
            0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
            // Right
            1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
            // Left
            -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
        ],
    },
    WEDGE: {
        positions: [

            // Back face: z = 0
            0.0, 0.0, 0.0,
            0.0, 1.0, 0.0,
            0.5, 1.0, 0.0,
            0.5, 0.0, 0.0,

            // Left face: x = 0
            0.0, 0.0, 0.0,
            0.0, 0.0, 0.5,
            0.0, 1.0, 0.5,
            0.0, 1.0, 0.0,

            // Diagonal face: x + z = 0.5
            0.5, 0.0, 0.0,
            0.5, 1.0, 0.0,
            0.0, 1.0, 0.5,
            0.0, 0.0, 0.5,

            // Top face: y = 1
            0.0, 1.0, 0.0,
            0.0, 1.0, 0.5,
            0.5, 1.0, 0.0,

            // Bottom face: y = 0
            0.0, 0.0, 0.0,
            0.5, 0.0, 0.0,
            0.0, 0.0, 0.5,

        ],

        indices: [

            // Back
            0, 1, 2,
            0, 2, 3,

            // Left
            4, 5, 6,
            4, 6, 7,

            // Diagonal
            8, 9, 10,
            8, 10, 11,

            // Top
            12, 13, 14,

            // Bottom
            15, 16, 17,

        ],

        textureCoordinates: [

            // Back: width 0.5, height 1
            0.0, 0.0,
            0.0, 1.0,
            0.5, 1.0,
            0.5, 0.0,

            // Left: depth 0.5, height 1
            0.0, 0.0,
            0.5, 0.0,
            0.5, 1.0,
            0.0, 1.0,

            // Diagonal: length sqrt(0.5)
            0.0, 0.0,
            0.0, 1.0,
            0.7071067812, 1.0,
            0.7071067812, 0.0,

            // Top
            0.0, 0.0,
            0.0, 0.5,
            0.5, 0.0,

            // Bottom
            0.0, 0.0,
            0.5, 0.0,
            0.0, 0.5,

        ],

        vertexNormals: [

            // Back: -Z
            0.0, 0.0, -1.0,
            0.0, 0.0, -1.0,
            0.0, 0.0, -1.0,
            0.0, 0.0, -1.0,

            // Left: -X
            -1.0, 0.0, 0.0,
            -1.0, 0.0, 0.0,
            -1.0, 0.0, 0.0,
            -1.0, 0.0, 0.0,

            // Diagonal: normalized (+X, 0, +Z)
            0.7071067812, 0.0, 0.7071067812,
            0.7071067812, 0.0, 0.7071067812,
            0.7071067812, 0.0, 0.7071067812,
            0.7071067812, 0.0, 0.7071067812,

            // Top: +Y
            0.0, 1.0, 0.0,
            0.0, 1.0, 0.0,
            0.0, 1.0, 0.0,

            // Bottom: -Y
            0.0, -1.0, 0.0,
            0.0, -1.0, 0.0,
            0.0, -1.0, 0.0,

        ],

    },
};

/** Shapes */


/**
 * shape paths
 * SVG format:
    * M moveto
    * L line
    * Z close path
 */
const SHAPE_PATH = (() => {

    const SIZE = ENGINE.INI.GRIDPIX;
    const HALF = SIZE / 2;
    const OFF = 8;
    const LEFT = HALF - OFF;
    const RIGHT = HALF + OFF;
    const T = OFF / 2;

    return {

        [EXT_MAPDICT.WEDGE]: {
            path: new Path2D(
                `M 0 0 L ${HALF} 0 L 0 ${HALF} Z`
            ),
            color: "#999",
        },
        [EXT_MAPDICT.TOPCORNERWEDGE]: {
            path: new Path2D(
                `M 0 0 L ${HALF} 0 L 0 ${HALF} Z`
            ),
            color: "#FBB",
        },
        [EXT_MAPDICT.BALCONY]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} ${OFF} L ${SIZE} ${SIZE - OFF} L 0 ${SIZE} Z`
            ),
            color: "#888",
        },
        [EXT_MAPDICT.CRENNEL]: {
            path: new Path2D(
                `M 0 ${HALF} L ${SIZE} ${HALF} L ${SIZE} ${SIZE} L 0 ${SIZE} Z`
            ),
            color: "#888",
        },
        [EXT_MAPDICT.ARCH]: {
            path: new Path2D(
                `M 0 0  L ${HALF} ${OFF} L ${SIZE} 0 L ${SIZE} ${SIZE} L ${HALF} ${SIZE - OFF} L 0 ${SIZE} Z`
            ),
            color: "#BBB",
        },
        [EXT_MAPDICT.HALFARCH]: {
            path: new Path2D(
                `M 0 ${HALF}  L ${HALF} ${HALF - OFF} L ${SIZE} ${HALF} L ${SIZE} ${SIZE} L ${HALF} ${SIZE - OFF} L 0 ${SIZE} Z`
            ),
            color: "#BBB",
        },
        [EXT_MAPDICT.GRILLE]: {
            path: new Path2D(`
            M ${LEFT - T} ${OFF} H ${LEFT + T} V ${SIZE - OFF} H ${LEFT - T} Z
            M ${RIGHT - T} ${OFF} H ${RIGHT + T} V ${SIZE - OFF} H ${RIGHT - T} Z
            M 0 ${HALF - T} H ${SIZE} V ${HALF + T} H 0 Z
        `),
            color: "#888",
        },
        [EXT_MAPDICT.ROUNDBOUND]: {
            path: new Path2D(
                `M ${OFF} 0 L ${SIZE - OFF} 0 
                L ${SIZE} ${HALF} L ${SIZE - OFF} ${SIZE}
                L ${OFF} ${SIZE} L 0 ${HALF} Z`
            ),
            color: "#BBB",
        },
        [EXT_MAPDICT.PILLAR]: {
            path: new Path2D(`
                M ${HALF} 0
                A ${HALF} ${HALF} 0 0 1 ${HALF} ${SIZE}
                A ${HALF} ${HALF} 0 0 1 ${HALF} 0
                Z
                `
            ),
            color: "#863e0b",
        },
        [EXT_MAPDICT.PILLAR3]: {
            path: new Path2D(`
                M ${HALF} 0
                A ${HALF} ${HALF} 0 0 1 ${HALF} ${SIZE}
                A ${HALF} ${HALF} 0 0 1 ${HALF} 0
                Z
                `
            ),
            color: "#8b4513",
        },
        [EXT_MAPDICT.EXTRUDEDWEDGE]: {
            path: new Path2D(
                `M 0 0 L 16 0 L 12 12 L 0 16 Z`
            ),
            color: "#999",
        },
        [EXT_MAPDICT.BIGARCH]: {
            path: new Path2D(
                `M 0 0 L ${HALF} ${OFF} L ${SIZE} 0 L 0 ${SIZE - OFF} Z`
            ),
            color: "#BBB",
        },
        [EXT_MAPDICT.CORNERWEDGE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L ${HALF} ${SIZE} L 0 ${SIZE} Z`
            ),
            color: "#999",
        },
        [EXT_MAPDICT.TIT]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${SIZE} L 0 ${SIZE} Z`
            ),
            color: "#1beba6",
        },
        [EXT_MAPDICT.ROUNDWEDGE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 A ${SIZE} ${SIZE} 0 0 1 0 ${SIZE} Z`
            ),
            color: "#999",
        },
        [EXT_MAPDICT.TOPHORIZONTALWEDGE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${OFF} L 0 ${OFF} Z`
            ),
            color: "#1beba6",
        },
        [EXT_MAPDICT.TOPDOORWEDGE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${OFF} L 0 ${OFF} Z`
            ),
            color: "#32d39d",
        },
        [EXT_MAPDICT.TOPDOOR2]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${OFF} L 0 ${OFF} Z`
            ),
            color: "#32d368",
        },
        [EXT_MAPDICT.HALFROOF]: {
            path: new Path2D(
                `M 0 0 
                L ${SIZE / 2} ${OFF} L ${SIZE} 0  
                L ${SIZE - OFF} ${OFF * 2} 
                L ${SIZE} ${SIZE}
                L 0 ${SIZE} 
                Z`
            ),
            color: "#999",
        },
        [EXT_MAPDICT.ROUNDBOUNDCORNER]: {
            path: new Path2D(
                `M ${SIZE} ${0} 
                L ${SIZE} ${SIZE} 
                L ${0} ${SIZE} 
                Z`
            ),
            color: "#1beba6",
        },
        [EXT_MAPDICT.CLIMBWALL]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${OFF} L 0 ${OFF} Z`
            ),
            color: "#d34f32",
        },
        [EXT_MAPDICT.PYRAMID]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} ${SIZE} 
                M ${SIZE} 0 L 0 ${SIZE}
                Z`
            ),
            color: "#d34f32",
        },
        [EXT_MAPDICT.ROOFWEDGE]: {
            path: new Path2D(
                `M ${SIZE / 2} ${SIZE / 2} L ${SIZE} ${SIZE} 
                L 0 ${SIZE}
                Z`
            ),
            color: "#32d372",
        },
        [EXT_MAPDICT.ROOFTOP]: {
            path: new Path2D(
                `M 0 ${SIZE / 2} L ${SIZE} ${SIZE / 2} Z`
            ),
            color: "#32d372",
        },
        [EXT_MAPDICT.BOTTOMHALFROOFWEDGE]: {
            path: new Path2D(
                `M ${SIZE / 3} ${SIZE}
                L  ${SIZE / 2} ${2 * SIZE / 3}
                L  ${2 * SIZE / 3} ${SIZE}
                Z`
            ),
            color: "#4f32d3",
        },
        [EXT_MAPDICT.TOPHALFROOFWEDGE]: {
            path: new Path2D(
                `M ${SIZE / 3} ${SIZE / 2}
                L  ${SIZE / 2} 0
                L  ${2 * SIZE / 3} ${SIZE / 2}
                Z`
            ),
            color: "#3c1ad3",
        },
        [EXT_MAPDICT.TINYTOP]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${SIZE} L 0 ${SIZE} Z`
            ),
            color: "#c1eb1b",
        },

    };

})();

const STATIC_OBJECT_PATH = (() => {

    const SIZE = ENGINE.INI.GRIDPIX;
    const HALF = SIZE / 2;
    const QUATER = SIZE / 4;
    const OFF = 8;
    const OFF2 = OFF * 2;
    const LEFT = HALF - OFF;
    const RIGHT = HALF + OFF;
    const T = OFF / 2;

    return {
        [EXT_MAPDICT.TABLE]: {
            path: new Path2D(
                `M ${OFF} ${OFF} L ${SIZE - OFF} ${OFF} L ${SIZE - OFF} ${SIZE - OFF} L ${OFF} ${SIZE - OFF} Z`
            ),
            color: "#f56372",
        },
        [EXT_MAPDICT.LADDER]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${OFF} L 0 ${OFF} Z`
            ),
            color: "#d34f32",
        },
        [EXT_MAPDICT.SOFA]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#d34f32",
        },
        [EXT_MAPDICT.BARREL_STATIC_UPRIGHT]: {
            path: new Path2D(`
                M ${HALF} 0
                A ${HALF} ${HALF} 0 0 1 ${HALF} ${SIZE}
                A ${HALF} ${HALF} 0 0 1 ${HALF} 0
                Z
                `
            ),
            color: "#0b4686",
        },
        [EXT_MAPDICT.BARREL_STATIC_HORIZONTAL]: {
            path: new Path2D(`
                M 0 0                       
                A ${HALF} ${HALF} 
                0 0 0 
                ${SIZE} 0
                Z
                `
            ),
            color: "#3989df",
        },
        [EXT_MAPDICT.ROUNDBOUND]: {
            path: new Path2D(
                `M ${OFF} 0 L ${SIZE - OFF} 0 
                L ${SIZE} ${HALF} L ${SIZE - OFF} ${SIZE}
                L ${OFF} ${SIZE} L 0 ${HALF} Z`
            ),
            color: "#BBB",
        },
        [EXT_MAPDICT.TREE]: {
            path: new Path2D(`
                M ${HALF} ${QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${SIZE - QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${QUATER}
                Z
                `
            ),
            color: "#0b8628",
        },
        [EXT_MAPDICT.TREE2]: {
            path: new Path2D(`
                M ${HALF} ${QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${SIZE - QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${QUATER}
                Z
                `
            ),
            color: "#a8d70d",
        },
        [EXT_MAPDICT.PALM]: {
            path: new Path2D(`
                M ${HALF} ${QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${SIZE - QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${QUATER}
                Z
                `
            ),
            color: "#5eec80",
        },
        [EXT_MAPDICT.PALM2]: {
            path: new Path2D(`
                M ${HALF} ${QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${SIZE - QUATER}
                A ${QUATER} ${QUATER} 0 0 1 ${HALF} ${QUATER}
                Z
                `
            ),
            color: "#5eec80",
        },
        [EXT_MAPDICT.CAULDRON]: {
            path: new Path2D(`
                M ${HALF} 0
                A ${HALF} ${HALF} 0 0 1 ${HALF} ${SIZE}
                A ${HALF} ${HALF} 0 0 1 ${HALF} 0
                Z
                `
            ),
            color: "#737475",
        },
        [EXT_MAPDICT.STATIC_WARDROBE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#d34f32",
        },
        [EXT_MAPDICT.FERN]: {
            path: new Path2D(`
                M ${HALF} 0
                A ${HALF} ${HALF} 0 0 1 ${HALF} ${SIZE}
                A ${HALF} ${HALF} 0 0 1 ${HALF} 0
                Z
                `
            ),
            color: "#12dd12",
        },
        [EXT_MAPDICT.BREEN_DESK]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#b79910",
        },
        [EXT_MAPDICT.DRESSER]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#f6cb0b",
        },
        [EXT_MAPDICT.WRITING_TABLE]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#f5cf28e0",
        },
        [EXT_MAPDICT.CABINET3]: {
            path: new Path2D(
                `M 0 0 L ${SIZE} 0 L ${SIZE} ${HALF} L 0 ${HALF} Z`
            ),
            color: "#d69c14e0",
        },
        [EXT_MAPDICT.STATUE]: {
            path: new Path2D(`
                M 0 0                       
                A ${HALF} ${HALF} 
                0 0 0 
                ${SIZE} 0
                Z
                `
            ),
            color: "#76df39",
        },
        [EXT_MAPDICT.STOOL]: {
            path: new Path2D(
                `M ${OFF2} ${OFF} L ${SIZE - OFF2} ${OFF} 
                L ${SIZE - OFF2} ${SIZE - OFF - HALF} L ${OFF2} ${SIZE - OFF - HALF} Z`
            ),
            color: "#3b2603",
        },
    };

})();

const SHAPE_TRANSFORM = {
    create(grid, angle, flip, originY = grid.z) {
        const radians = Math.radians(angle);

        return {
            originX: grid.x,
            originY,
            originZ: grid.y,
            cos: Math.cos(radians),
            sin: Math.sin(radians),
            flip,
        };
    },
    pointToWorld(point, transform, out = {}) {
        /*
         * Canonical element coordinates use the centre of
         * the grid cell as their yaw pivot.
         */
        const x = point.x - 0.5;
        const z = point.z - 0.5;
        const y = transform.flip ? 1 - point.y : point.y;

        out.x = transform.originX + 0.5 + x * transform.cos - z * transform.sin;
        out.y = transform.originY + y;
        out.z = transform.originZ + 0.5 + x * transform.sin + z * transform.cos;

        return out;
    },
    normalToWorld(normal, transform, out = {}) {
        /*
         * Normals are rotated and flipped, but never translated or moved.
         */
        const ny = transform.flip ? -normal.y : normal.y;

        out.x = normal.x * transform.cos - normal.z * transform.sin;
        out.y = ny;
        out.z = normal.x * transform.sin + normal.z * transform.cos;

        return out;
    },
    compilePlacedCollider(element, transform) {
        if (element.collisionMode === COLLISION_MODE.NONE) {
            return { planes: null, };
        }
        const worldPlanes = [];

        for (const plane of element.planes.planes) {
            const normal = plane.normal;

            /*
             * Because normal has length 1, normal * d is
             * guaranteed to lie on the plane.
             */
            const localPlanePoint = { x: normal.x * plane.d, y: normal.y * plane.d, z: normal.z * plane.d, };
            const worldNormal = SHAPE_TRANSFORM.normalToWorld(normal, transform);
            const worldPlanePoint = SHAPE_TRANSFORM.pointToWorld(localPlanePoint, transform);
            const worldD = worldNormal.x * worldPlanePoint.x + worldNormal.y * worldPlanePoint.y + worldNormal.z * worldPlanePoint.z;
            worldPlanes.push({ normal: worldNormal, d: worldD, });
        }

        return {
            planes: worldPlanes,
        };
    },
    compileExtendedColliders(GA) {
        const colliders = new Array(GA.extendedMap.length);

        for (const [index, value] of GA.extendedMap.entries()) {
            if (!EXT_MAPDICT.isUsed(value)) continue;

            const description = EXT_MAPDICT.getAll(value);
            const registry = description.isStaticObject ? EXT_TO_STATIC_OBJECT : EXT_TO_SHAPE;
            const shapeName = registry[description.shapeIndex];
            const element = ELEMENT[shapeName];
            const grid = GA.indexToGrid(index);
            const transform = SHAPE_TRANSFORM.create(grid, description.angle, description.flip);

            colliders[index] = {
                shapeIndex: description.shapeIndex,
                isStaticObject: description.isStaticObject,
                element,
                transform,
                ...SHAPE_TRANSFORM.compilePlacedCollider(element, transform),
            };
        }

        return colliders;
    }

};

//END
console.log(`%cELEMENT ${ELEMENT.VERSION} loaded.`, ELEMENT.CSS);