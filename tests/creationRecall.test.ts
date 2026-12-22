import {test, expect} from "vitest";
import {recallCreations} from "../src/lib/utils/creationRecall";
test("creation recall needs relevance, respects budget and does not invent sources",()=>{
 const rows:[string,string,string][]=[["Wildlife","image","blue owl"],["Hike","map","cave path"],["Autumn","image","fox"]];
 expect(recallCreations(rows,"What did we make?",300)).toEqual([]);
 expect(recallCreations(rows,"What was the owl?",300)).toEqual(["image · blue owl (chat Wildlife)"]);
 expect(recallCreations(rows,"cave",5)).toEqual([]);
});
