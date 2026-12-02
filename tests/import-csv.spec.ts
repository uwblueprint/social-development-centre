import { expect, test } from "@playwright/test";
import { parseCsv } from "../src/app/admin/people/csv";

/* Unit tests for how the People import reads a CSV file's separator (no browser). */

test("a comma-separated file splits on commas", () => {
  expect(parseCsv("First name,Last name,Email\nAna,Lee,ana@x.org\n")).toEqual([
    ["First name", "Last name", "Email"],
    ["Ana", "Lee", "ana@x.org"],
  ]);
});

test("a semicolon-separated file (Excel in many locales) splits on semicolons", () => {
  expect(parseCsv("﻿First name;Last name;Email\r\nAna;Lee;ana@x.org\r\n")).toEqual([
    ["First name", "Last name", "Email"],
    ["Ana", "Lee", "ana@x.org"],
  ]);
});

test("a quoted comma stays in its cell in a semicolon file", () => {
  expect(parseCsv('Name;Email;Tags\n"Lee, Ana";ana@x.org;"Board, Volunteer"\n')).toEqual([
    ["Name", "Email", "Tags"],
    ["Lee, Ana", "ana@x.org", "Board, Volunteer"],
  ]);
});

test("a quoted semicolon stays in its cell in a comma file", () => {
  expect(parseCsv('Name,Email,Tags\nAna,ana@x.org,"Board; Volunteer"\n')).toEqual([
    ["Name", "Email", "Tags"],
    ["Ana", "ana@x.org", "Board; Volunteer"],
  ]);
});

test("a header with both separators outside quotes is read as comma-separated", () => {
  expect(parseCsv("Name;Nickname,Email\nAna;A,ana@x.org\n")).toEqual([
    ["Name;Nickname", "Email"],
    ["Ana;A", "ana@x.org"],
  ]);
});

test("a header whose only semicolon is inside quotes is read as comma-separated", () => {
  expect(parseCsv('"Name;Nickname",Email\nAna,ana@x.org\n')).toEqual([
    ["Name;Nickname", "Email"],
    ["Ana", "ana@x.org"],
  ]);
});

test("a one-column file has no separator to find", () => {
  expect(parseCsv("Email\nana@x.org\n")).toEqual([["Email"], ["ana@x.org"]]);
});

test("a file that starts with a blank line finds its separator on the first line with text", () => {
  expect(parseCsv("\r\n  \r\nName;Email\r\nAna;ana@x.org\r\n")).toEqual([
    ["Name", "Email"],
    ["Ana", "ana@x.org"],
  ]);
});

test("Excel's sep=; first line sets the separator and isn't a row", () => {
  expect(parseCsv("SEP=;\r\nName;Email\r\nLee, Ana;ana@x.org\r\n")).toEqual([
    ["Name", "Email"],
    ["Lee, Ana", "ana@x.org"],
  ]);
});

test("Excel's sep=, first line before a comma file isn't a row", () => {
  expect(parseCsv("\n sep=, \nName,Email\nAna,ana@x.org\n")).toEqual([
    ["Name", "Email"],
    ["Ana", "ana@x.org"],
  ]);
});
