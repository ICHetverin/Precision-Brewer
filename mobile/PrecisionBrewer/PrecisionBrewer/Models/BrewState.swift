//
//  BrewState.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

struct BrewState : Decodable {
    let sessionId: String?
    let seq: Int
    let recipeId: String?
    let elapsedMs: Int
    let weightG: Double
    let stepIndex: Int?
    let phase: BrewPhase
    let remainingMs: Int
    let targetG: Double?
    let version: Int
    let type: String
}
