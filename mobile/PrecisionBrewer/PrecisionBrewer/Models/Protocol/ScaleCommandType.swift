//
//  ScaleCommandType.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

enum ScaleCommandType: String, Codable {
    case loadRecipe
    case start
    case tare
    case finish
    case getState
}
