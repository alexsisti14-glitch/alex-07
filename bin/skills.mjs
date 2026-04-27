#!/usr/bin/env node
import { execSync } from "child_process";
import { existsSync, mkdirSync, readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const [, , command, target] = process.argv;

function usage() {
  console.error("Usage: skills add <owner/repo>");
  process.exit(1);
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const result = {};
  for (const line of match[1].split("\n")) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    result[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return result;
}

async function fetchSkillMd(owner, repo) {
  for (const branch of ["main", "master"]) {
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/SKILL.md`;
    try {
      const res = await fetch(url);
      if (res.ok) return { text: await res.text(), branch };
    } catch {}
  }
  throw new Error(`Could not fetch SKILL.md from ${owner}/${repo}`);
}

async function add(ownerRepo) {
  if (!ownerRepo || !ownerRepo.includes("/")) usage();
  const [owner, repo] = ownerRepo.split("/");

  console.log(`Fetching skill from ${owner}/${repo}...`);
  const { text: skillMd, branch } = await fetchSkillMd(owner, repo);

  const meta = parseFrontmatter(skillMd);
  const skillName = meta.name || repo;

  const skillsDir = join(homedir(), ".claude", "skills");
  const dest = join(skillsDir, skillName);

  mkdirSync(skillsDir, { recursive: true });

  if (existsSync(dest)) {
    console.log(`Updating existing skill at ${dest}...`);
    execSync(`git -C "${dest}" pull`, { stdio: "inherit" });
  } else {
    console.log(`Cloning into ${dest}...`);
    execSync(
      `git clone --branch ${branch} https://github.com/${owner}/${repo}.git "${dest}"`,
      { stdio: "inherit" }
    );
  }

  console.log(`\nSkill "${skillName}" installed successfully.`);
  if (meta.description) {
    console.log(`Description: ${meta.description}`);
  }
  console.log(`\nLocation: ${dest}`);
  console.log(
    `\nTo use: invoke the "${skillName}" skill in Claude Code via /${skillName}`
  );
}

if (command === "add") {
  add(target).catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
} else {
  usage();
}
