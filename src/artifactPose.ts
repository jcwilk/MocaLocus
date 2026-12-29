/** When set, renderer draws only this humanoid kind (pose snapshot cells). */
export type ArtifactPoseSubject = 'hero' | 'companion' | 'imp' | null;

let subject: ArtifactPoseSubject = null;

export function setArtifactPoseSubject(kind: ArtifactPoseSubject): void {
  subject = kind;
}

export function artifactPoseHides(kind: Exclude<ArtifactPoseSubject, null>): boolean {
  return subject !== null && subject !== kind;
}

export function artifactPoseActive(): boolean {
  return subject !== null;
}