//
//  MessageHeader.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

struct MessageHeader : Decodable {
    let version: Int
    let type: String
}
