import type { Event } from "./api/client";

// The food at an event (backend `Event.MEALS`): what the host picks in the Event panel, and what the table is called.
// With no food, guests are not asked what they bring, and the table shows who is coming, each with a mark.
export type Meal = Event["meal"];

// `seat`: where the host's place is, as guests see the table.
export const MEALS: { key: Meal; name: string; title: string; seat: string }[] = [
  { key: "dinner", name: "Dinner", title: "The dinner table so far", seat: "at the dinner table" },
  { key: "lunch", name: "Lunch", title: "The lunch table so far", seat: "at the lunch table" },
  { key: "brunch", name: "Brunch", title: "The brunch table so far", seat: "at the brunch table" },
  { key: "snacks", name: "Snacks", title: "The snack table so far", seat: "at the snack table" },
  { key: "none", name: "No food", title: "Who's coming so far", seat: "among those who are coming" },
];

const mealOf = (key: string) => MEALS.find((meal) => meal.key === key) ?? MEALS[0];
export const mealName = (key: string) => mealOf(key).name;
export const tableTitle = (key: string) => mealOf(key).title;
export const hostSeat = (key: string) => mealOf(key).seat;
export const hasFood = (key: string) => key !== "none";
