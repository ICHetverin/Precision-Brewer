//
//  Recipe.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

import Foundation

struct Recipe {
    let id: UUID
    let name: String
    let coffeeMass: Double
    let waterMass: Double
    let steps: [RecipeStep]
}
