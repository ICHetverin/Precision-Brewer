//
//  BrewPhase.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

enum BrewPhase : String, Codable {
    case idle
    case ready
    case armed
    case pour
    case pause
    case drain
    case done
    
    var title: String {
        switch self {
        case .idle: "Ожидание рецепта"
        case .ready: "Готово к старту"
        case .armed: "Ожидание первой воды"
        case .pour: "Пролив"
        case .pause: "Пауза"
        case .drain: "Ожидание стекания"
        case .done: "Завершено"
        }
    }
}
