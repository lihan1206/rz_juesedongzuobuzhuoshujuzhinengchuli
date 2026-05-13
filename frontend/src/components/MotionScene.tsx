import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { DataPoint } from "../types";

type Props = {
  points: DataPoint[];
  frameNumber: number;
};

type FrameJoint = {
  name: string;
  x: number;
  y: number;
  z: number;
};

export function MotionScene({ points, frameNumber }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const frameJoints = useMemo<FrameJoint[]>(() => {
    const map = new Map<string, FrameJoint>();
    points
      .filter((item) => item.frame_number === frameNumber)
      .forEach((item) => {
        map.set(item.joint_name, { name: item.joint_name, x: item.x, y: item.y, z: item.z });
      });
    return Array.from(map.values());
  }, [points, frameNumber]);

  useEffect(() => {
    const element = mountRef.current;
    if (!element || frameJoints.length === 0) {
      return;
    }

    const width = element.clientWidth;
    const height = element.clientHeight;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07111f");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(45, 35, 60);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    element.innerHTML = "";
    element.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    const directional = new THREE.DirectionalLight(0x9ee7ff, 1.3);
    directional.position.set(40, 60, 30);
    scene.add(directional);

    const grid = new THREE.GridHelper(120, 12, 0x334155, 0x1e293b);
    scene.add(grid);

    const axesHelper = new THREE.AxesHelper(20);
    scene.add(axesHelper);

    const positions = frameJoints.map((item) => new THREE.Vector3(item.x, item.y, item.z));
    const center = positions.reduce((acc, item) => acc.add(item), new THREE.Vector3()).multiplyScalar(1 / positions.length);

    const root = frameJoints[0];
    const rootPosition = new THREE.Vector3(root.x, root.y, root.z);

    const nodes = new Map<string, THREE.Mesh>();
    frameJoints.forEach((joint) => {
      const geometry = new THREE.SphereGeometry(1.1, 20, 20);
      const material = new THREE.MeshStandardMaterial({
        color: joint.name === root.name ? "#38bdf8" : "#a78bfa",
        metalness: 0.15,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(joint.x - center.x, joint.y - center.y, joint.z - center.z);
      scene.add(mesh);
      nodes.set(joint.name, mesh);
    });

    frameJoints.slice(1).forEach((joint, index) => {
      const parent = nodes.get(root.name);
      const child = nodes.get(joint.name);
      if (!parent || !child) {
        return;
      }
      const pointsLine = [
        new THREE.Vector3(parent.position.x, parent.position.y, parent.position.z),
        new THREE.Vector3(child.position.x, child.position.y, child.position.z),
      ];
      const geometry = new THREE.BufferGeometry().setFromPoints(pointsLine);
      const material = new THREE.LineBasicMaterial({ color: index % 2 === 0 ? "#38bdf8" : "#34d399" });
      scene.add(new THREE.Line(geometry, material));
    });

    const rootMarker = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.2, 2.2),
      new THREE.MeshStandardMaterial({ color: "#f59e0b" }),
    );
    rootMarker.position.copy(rootPosition).sub(center);
    scene.add(rootMarker);

    camera.lookAt(center);

    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(animate);
    };
    let animationFrame = window.requestAnimationFrame(animate);

    const onResize = () => {
      const nextWidth = element.clientWidth;
      const nextHeight = element.clientHeight;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        if ((object as THREE.Mesh).geometry) {
          (object as THREE.Mesh).geometry.dispose();
        }
        if ((object as THREE.Mesh).material) {
          const material = (object as THREE.Mesh).material;
          if (Array.isArray(material)) {
            material.forEach((item) => item.dispose());
          } else {
            material.dispose();
          }
        }
      });
    };
  }, [frameJoints]);

  return <div ref={mountRef} style={{ width: "100%", height: 420, borderRadius: 20, overflow: "hidden" }} />;
}

