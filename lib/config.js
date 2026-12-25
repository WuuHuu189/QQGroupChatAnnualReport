"use strict";

const fs = require("fs");

function readConfig(configPath) {
  if (!configPath) return {};
  if (!fs.existsSync(configPath)) {
    throw new Error(`找不到配置文件：${configPath}`);
  }
  let config;
  try {
    config = JSON.parse(
      fs.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "")
    );
  } catch (error) {
    throw new Error(`配置文件不是有效 JSON：${error.message}`);
  }
  validateConfig(config);
  return config;
}

function expectArray(config, field) {
  if (config[field] !== undefined && !Array.isArray(config[field])) {
    throw new Error(`配置项 ${field} 应为数组。`);
  }
}

function expectObject(config, field) {
  if (
    config[field] !== undefined &&
    (config[field] === null ||
      typeof config[field] !== "object" ||
      Array.isArray(config[field]))
  ) {
    throw new Error(`配置项 ${field} 应为对象。`);
  }
}

function expectString(config, field) {
  if (config[field] !== undefined && typeof config[field] !== "string") {
    throw new Error(`配置项 ${field} 应为字符串。`);
  }
}

function validateConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("配置 JSON 顶层应为对象。");
  }
  for (const field of [
    "bot_internal_ids",
    "bot_public_ids",
    "human_internal_ids",
    "human_public_ids",
    "bot_name_patterns",
    "blocked_phrases",
    "selected_images",
    "moments",
    "annual_keywords",
    "forbidden_tokens",
    "image_sample_strata",
  ]) {
    expectArray(config, field);
  }
  for (const field of [
    "field_map",
    "public_display_names",
    "topics",
    "bot_roles",
    "member_profiles",
    "image_category_names",
    "private_labels",
  ]) {
    expectObject(config, field);
  }
  for (const field of [
    "group_name",
    "theme_sentence",
    "coverage_end",
    "summary_headline",
    "summary_text",
    "summary_privacy",
  ]) {
    expectString(config, field);
  }
  if (
    config.anonymous_members !== undefined &&
    typeof config.anonymous_members !== "boolean"
  ) {
    throw new Error("配置项 anonymous_members 应为布尔值。");
  }
  if (config.field_map) {
    for (const [key, value] of Object.entries(config.field_map)) {
      if (value !== null && typeof value !== "string") {
        throw new Error(`配置项 field_map.${key} 应为字符串。`);
      }
    }
  }
  if (config.topics) {
    for (const [topic, keywords] of Object.entries(config.topics)) {
      if (
        !Array.isArray(keywords) ||
        keywords.some((keyword) => typeof keyword !== "string" || !keyword.trim())
      ) {
        throw new Error(`配置项 topics["${topic}"] 应为非空字符串数组。`);
      }
    }
  }
  if (config.private_labels) {
    for (const key of ["self", "other"]) {
      if (
        config.private_labels[key] !== undefined &&
        typeof config.private_labels[key] !== "string"
      ) {
        throw new Error(`配置项 private_labels.${key} 应为字符串。`);
      }
    }
  }
  for (const [index, image] of (config.selected_images || []).entries()) {
    if (!image || typeof image !== "object" || typeof image.file_name !== "string") {
      throw new Error(`配置项 selected_images[${index}] 缺少字符串 file_name。`);
    }
  }
  for (const [index, moment] of (config.moments || []).entries()) {
    if (!moment || typeof moment !== "object" || !Array.isArray(moment.messages)) {
      throw new Error(`配置项 moments[${index}] 缺少 messages 数组。`);
    }
    for (const [messageIndex, message] of moment.messages.entries()) {
      if (!message || !Number.isInteger(Number(message.source_index))) {
        throw new Error(
          `配置项 moments[${index}].messages[${messageIndex}] 缺少整数 source_index。`
        );
      }
    }
  }
}

function makeConfigSkeleton(analysisResult) {
  const members = analysisResult.membersInternal?.members || [];
  const publicNames = {};
  const botInternalIds = [];
  const humanInternalIds = [];
  for (const member of members) {
    publicNames[member.public_id] = "";
    if (member.member_type === "bot") botInternalIds.push(member.internal_id);
    else humanInternalIds.push(member.internal_id);
  }
  const suggestedTopics = Object.fromEntries(
    (analysisResult.reportData.topics?.items || []).slice(0, 6).map((topic) => [
      topic.topic,
      (topic.top_keywords || []).map((item) => item.keyword).slice(0, 8),
    ])
  );
  const suggestedMoments = (analysisResult.reportData.moments || []).map(
    (moment) => ({
      title: moment.title,
      badge: moment.badge,
      note: moment.note,
      messages: (moment.messages || []).map((message) => ({
        source_index: message.source_index,
      })),
    })
  );
  return {
    _note:
      "本文件含真实成员 ID 与昵称，只留在本机。公开报告默认使用最新群昵称，不写入内部 ID；可用 public_display_names 覆盖，或把 anonymous_members 设为 true 恢复群友编号。",
    group_name: analysisResult.reportData.group_name,
    theme_sentence: "",
    coverage_end: "",
    field_map: {
      time: "",
      sender_id: "",
      sender_name: "",
      content: "",
    },
    public_display_names: publicNames,
    anonymous_members: false,
    human_internal_ids: humanInternalIds,
    bot_internal_ids: botInternalIds,
    bot_name_patterns: ["bot", "机器人", "助手", "管家"],
    profile_min_messages: 10,
    max_profiles: 12,
    blocked_phrases: [],
    topics: suggestedTopics,
    bot_roles: {},
    member_profiles: {},
    selected_images: [],
    moments: suggestedMoments,
    annual_keywords: [],
    summary_headline: "",
    summary_text: "",
    summary_privacy: "",
    forbidden_tokens: [],
    _image_candidates: (analysisResult.mediaIndex?.images || [])
      .slice(0, 20)
      .map((image) => ({
        file_name: image.file_name,
        human_reference_parts: image.human_reference_parts,
        first_time: image.first_time,
        last_time: image.last_time,
      })),
    member_directory: members.map((member) => ({
      public_id: member.public_id,
      internal_id: member.internal_id,
      detected_type: member.member_type,
      nicknames: member.nicknames,
      message_records: member.message_records,
    })),
  };
}

function makePrivateConfigSkeleton() {
  return {
    _note:
      "私聊配置只保存展示标签、主题、精选图片和文案，不保存目标 QQ 或聊天原文。",
    private_labels: {
      self: "本机账号",
      other: "对方账号",
    },
    blocked_phrases: [],
    selected_images: [],
    coverage_end: "",
    summary_headline: "",
    summary_text: "",
    forbidden_tokens: [],
  };
}

module.exports = {
  makeConfigSkeleton,
  makePrivateConfigSkeleton,
  readConfig,
  validateConfig,
};
